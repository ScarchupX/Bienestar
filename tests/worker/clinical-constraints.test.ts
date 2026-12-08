/** La base impide editar o borrar registros clínicos y refuerza sus reglas (data-model). */
import { env } from "cloudflare:workers";
import { beforeAll, describe, expect, it } from "vitest";
import migration from "../../migrations/0005_massive_ulik.sql?raw";
import { appointmentAt, createSessionDoctor, halfHour, insertConsultation, insertMedication, type SessionDoctor } from "./clinical-helpers";
import { createTestUser } from "./helpers";
import { createStudent, row } from "./schedule-helpers";

const run = (query: string, ...params: unknown[]) => env.DB.prepare(query).bind(...params).run();
const id = () => crypto.randomUUID();

let doctor: SessionDoctor;
let student: Awaited<ReturnType<typeof createStudent>>;
let consultationId: string;
let appointmentId: string;
let medicationId: string;

const prescription = (recetaId: string, kind: string, consultation = consultationId) =>
	run(
		"INSERT INTO receta (id, code, consulta_id, estudiante_id, medico_id, kind, issued_at) VALUES (?, ?, ?, ?, ?, ?, 1)",
		recetaId,
		recetaId,
		consultation,
		student.id,
		doctor.id,
		kind,
	);

const item = (recetaId: string, position: number, medication = medicationId) =>
	run(
		"INSERT INTO detalle_receta (receta_id, position, medicamento_id, medication_name, presentation, dose, frequency, duration, quantity) VALUES (?, ?, ?, 'x', 'x', 'x', 'x', 'x', 1)",
		recetaId,
		position,
		medication,
	);

beforeAll(async () => {
	doctor = await createSessionDoctor();
	student = await createStudent();
	appointmentId = (await appointmentAt(doctor, student.id, halfHour(Date.now()))).id;
	consultationId = await insertConsultation(appointmentId);
	medicationId = await insertMedication();
	await run("INSERT INTO signos_vitales (consulta_id, heart_rate) VALUES (?, 70)", consultationId);
	await run("INSERT INTO diagnostico (consulta_id, rank, code, description, type) VALUES (?, 'primary', 'J00', 'x', 'definitive')", consultationId);
	await run("INSERT INTO tratamiento (consulta_id, instructions) VALUES (?, 'x')", consultationId);
	await run("INSERT INTO descanso_medico (id, code, consulta_id, starts_at, ends_at, issued_at) VALUES ('dm-1', 'DM-1', ?, 0, 86400000, 1)", consultationId);
	await run("INSERT INTO adenda (id, consulta_id, medico_id, kind, text, created_at) VALUES ('ad-1', ?, ?, 'manual', 'Texto', 1)", consultationId, doctor.id);
	await run("INSERT INTO auditoria_clinica (id, occurred_at, actor_id, action, resource_type) VALUES ('au-1', 1, ?, 'viewed', 'record')", doctor.id);
	await prescription("rec-1", "primary");
	await item("rec-1", 1);
});

describe("inmutabilidad", () => {
	it.each([
		["consulta", "symptoms = 'otro'"],
		["signos_vitales", "heart_rate = 80"],
		["diagnostico", "type = 'presumptive'"],
		["tratamiento", "instructions = 'otra'"],
		["detalle_receta", "quantity = 2"],
		["descanso_medico", "issued_at = 2"],
		["adenda", "text = 'Otro texto'"],
		["auditoria_clinica", "action = 'denied'"],
	])("%s no admite UPDATE ni DELETE", async (table, set) => {
		await expect(run(`UPDATE ${table} SET ${set}`)).rejects.toThrow(/solo lectura/);
		await expect(run(`DELETE FROM ${table}`)).rejects.toThrow(/solo lectura/);
	});

	it("la receta no se borra y solo se anula una vez", async () => {
		await expect(run("DELETE FROM receta")).rejects.toThrow(/no se elimina/);
		await expect(run("UPDATE receta SET issued_at = 9 WHERE id = 'rec-1'")).rejects.toThrow(/una vez/);
		await prescription("rec-anular", "complementary");
		await run("UPDATE receta SET annulled_at = 2, annul_reason = 'Motivo' WHERE id = 'rec-anular'");
		await expect(run("UPDATE receta SET annulled_at = 3 WHERE id = 'rec-anular'")).rejects.toThrow(/una vez/);
	});
});

describe("reglas en la base", () => {
	it("una consulta por cita y una receta principal", async () => {
		await expect(insertConsultation(appointmentId)).rejects.toThrow(/UNIQUE/);
		await expect(prescription(id(), "primary")).rejects.toThrow(/UNIQUE/);
	});

	it("máximo 2 complementarias vigentes: las anuladas no cuentan", async () => {
		await prescription("rec-c1", "complementary");
		await prescription("rec-c2", "complementary");
		await expect(prescription(id(), "complementary")).rejects.toThrow(/PRESCRIPTION_LIMIT/);
	});

	it("posiciones 1 a 10 y medicamento sin repetir", async () => {
		await expect(item("rec-1", 11, await insertMedication())).rejects.toThrow(/CHECK/);
		await expect(item("rec-1", 2)).rejects.toThrow(/UNIQUE/);
	});

	it("rechaza diagnóstico repetido, signos fuera de rango y descanso que no dure 24 h", async () => {
		const other = await insertConsultation((await appointmentAt(doctor, (await createStudent()).id, halfHour(Date.now()))).id);
		const diagnosis = (rank: string) =>
			run("INSERT INTO diagnostico (consulta_id, rank, code, description, type) VALUES (?, ?, 'J00', 'x', 'definitive')", other, rank);
		await diagnosis("primary");
		await expect(diagnosis("secondary")).rejects.toThrow(/UNIQUE/);
		for (const values of ["(?, 29, NULL, NULL)", "(?, NULL, 120, NULL)", "(?, NULL, 80, 90)"]) {
			await expect(
				run(`INSERT INTO signos_vitales (consulta_id, heart_rate, bp_systolic, bp_diastolic) VALUES ${values}`, other),
			).rejects.toThrow(/CHECK/);
		}
		await expect(
			run("INSERT INTO descanso_medico (id, code, consulta_id, starts_at, ends_at, issued_at) VALUES ('dm-2', 'DM-2', ?, 0, 100, 1)", other),
		).rejects.toThrow(/CHECK/);
	});

	it("cancelar la cita o dejarla por reprogramar borra su borrador", async () => {
		for (const status of ["cancelled", "reschedule_required"]) {
			const appointment = await appointmentAt(doctor, (await createStudent()).id, halfHour(Date.now()));
			await run("INSERT INTO borrador_consulta VALUES (?, ?, '{}', 1, 'e', 1)", appointment.id, doctor.id);
			await run(
				"UPDATE cita SET status = ?1, dbu_reason = 'Motivo', cancelled_at = 1, cancelled_by = ?2, cancel_reason = 'Motivo', cancel_late = 0, cancel_counts = 0 WHERE id = ?3",
				status,
				doctor.id,
				appointment.id,
			);
			expect(await row("SELECT 1 FROM borrador_consulta WHERE cita_id = ?", appointment.id)).toBeNull();
		}
	});

	it("carga el catálogo CIE-10 con búsqueda sin tildes", async () => {
		const total = await row<{ n: number }>("SELECT COUNT(*) AS n FROM codigo_cie10");
		expect(total!.n).toBeGreaterThanOrEqual(55);
		expect(await row("SELECT 1 FROM codigo_cie10 WHERE search_text LIKE '%rinofaringitis%resfriado comun%'")).not.toBeNull();
	});
});

describe("número de historia (FR-024)", () => {
	const record = (userId: string) =>
		row<{ number: string }>("SELECT h.number FROM historial_clinico h JOIN antecedente a USING (estudiante_id) WHERE estudiante_id = ?", userId);

	it("el alta crea historial y antecedentes con el año de Lima", async () => {
		const user = await createTestUser({ withProfile: false });
		// 02:00 UTC del 1 de enero de 2031 sigue siendo 2030 en Lima.
		await run("UPDATE usuario SET created_at = ? WHERE id = ?", Date.UTC(2031, 0, 1, 2), user.id);
		await run("INSERT INTO estudiante (usuario_id, student_code, escuela_profesional_id) VALUES (?, '99000001', 'esc-sistemas')", user.id);
		expect((await record(user.id))!.number).toBe("HC-2030-0001");
	});

	it("la carga inicial numera a los existentes y el alta siguiente no choca", async () => {
		await run("DELETE FROM antecedente");
		await run("DELETE FROM historial_clinico");
		await run("DELETE FROM contador_clinico WHERE kind = 'HC'");
		for (const statement of migration.split("--> statement-breakpoint").filter((part) => part.includes("-- [carga]"))) {
			await run(statement);
		}
		const totals = await row<{ students: number; records: number }>(
			"SELECT (SELECT COUNT(*) FROM estudiante) AS students, (SELECT COUNT(*) FROM historial_clinico) AS records",
		);
		expect(totals!.records).toBe(totals!.students);
		const next = await createTestUser({ role: "student" });
		expect((await record(next.id))!.number).toMatch(/^HC-\d{4}-\d{4}$/);
	});
});
