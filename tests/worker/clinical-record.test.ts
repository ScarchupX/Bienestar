/** Historial clínico y recetas (FR-027, FR-030, FR-031). */
import type { ClinicalRecord, Patient, Prescription } from "@shared/clinical";
import { env } from "cloudflare:workers";
import { describe, expect, it } from "vitest";
import { appointmentAt, auditRows, createSessionDoctor, halfHour, insertConsultation, type SessionDoctor } from "./clinical-helpers";
import { apiFetch, json } from "./helpers";
import { createStudent, DAY } from "./schedule-helpers";

type Student = Awaited<ReturnType<typeof createStudent>>;

/** Atención guardada hace `daysAgo` días. */
async function attention(doctor: SessionDoctor, student: Student, daysAgo: number): Promise<string> {
	const { id } = await appointmentAt(doctor, student.id, halfHour(Date.now() - daysAgo * DAY), { arrivedAt: Date.now() });
	return insertConsultation(id);
}

async function prescription(doctor: SessionDoctor, student: Student, consultationId: string, code: string, issuedAt: number) {
	await env.DB.prepare(
		`INSERT INTO receta (id, code, consulta_id, estudiante_id, medico_id, kind, issued_at) VALUES (?1, ?1, ?2, ?3, ?4, 'primary', ?5)`,
	)
		.bind(code, consultationId, student.id, doctor.id, issuedAt)
		.run();
}

const myRecord = async (student: Student, page = 1) =>
	json<ClinicalRecord>(await apiFetch(`/me/clinical-record?page=${page}`, { cookie: student.cookie }));

describe("mi historial", () => {
	it("sin atenciones muestra la tarjeta con antecedentes sin registrar", async () => {
		const student = await createStudent();
		const record = await myRecord(student);
		expect(record).toMatchObject({
			patient: { id: student.id, recordNumber: expect.stringMatching(/^HC-/) as string },
			antecedents: { bloodType: null, allergies: null, version: 1, updatedAt: null, updatedByName: null },
			counts: { consultations: 0, prescriptions: 0 },
			consultations: [],
			meta: { page: 1, total: 0 },
		});
		expect(record.patient.school).toBeTruthy();
	});

	it("lista de 10 en 10 por fecha de atención, solo lo propio, sin borradores y sin acciones", async () => {
		const doctor = await createSessionDoctor();
		const student = await createStudent();
		const ids: string[] = [];
		for (let daysAgo = 11; daysAgo >= 1; daysAgo -= 1) ids.push(await attention(doctor, student, daysAgo));
		await attention(doctor, await createStudent(), 1);
		const pending = await appointmentAt(doctor, student.id, halfHour(Date.now()), { arrivedAt: Date.now() });
		await env.DB.prepare("INSERT INTO borrador_consulta VALUES (?, ?, '{\"symptoms\":\"SECRETO\"}', 1, 'e', 1)").bind(pending.id, doctor.id).run();

		const first = await myRecord(student);
		expect(first.counts.consultations).toBe(11);
		expect(first.meta).toMatchObject({ pageSize: 10, total: 11, totalPages: 2 });
		expect(first.consultations.map((item) => item.id)).toEqual([...ids].reverse().slice(0, 10));
		expect(first.consultations[0]).toMatchObject({
			symptoms: "Síntoma ficticio",
			actions: { canAddAddendum: false, canAddPrescription: false },
		});
		expect(JSON.stringify(first)).not.toContain("SECRETO");
		expect((await myRecord(student, 2)).consultations.map((item) => item.id)).toEqual([ids[0]]);
	});

	it("lista mis recetas de la más reciente a la más antigua", async () => {
		const doctor = await createSessionDoctor();
		const student = await createStudent();
		await prescription(doctor, student, await attention(doctor, student, 2), "R-2000-00101", 1000);
		await prescription(doctor, student, await attention(doctor, student, 1), "R-2000-00102", 2000);
		const { items } = await json<{ items: Prescription[] }>(await apiFetch("/me/prescriptions", { cookie: student.cookie }));
		expect(items.map((item) => [item.code, item.canAnnul])).toEqual([
			["R-2000-00102", false],
			["R-2000-00101", false],
		]);
		expect(items[0]!.doctor.specialty).toBeTruthy();
		expect((await myRecord(student)).counts.prescriptions).toBe(2);
	});
});

const search = async (doctor: SessionDoctor, q: string) =>
	(await json<{ items: Patient[] }>(await apiFetch(`/doctor/patients?q=${encodeURIComponent(q)}`, { cookie: doctor.cookie }))).items;

const rename = (studentId: string, firstNames: string, lastNames: string, searchText: string) =>
	env.DB.prepare("UPDATE usuario SET first_names = ?, last_names = ?, search_text = ? WHERE id = ?")
		.bind(firstNames, lastNames, searchText, studentId)
		.run();

describe("pacientes del médico", () => {
	it("busca por nombre, apellidos o código sin tildes y solo entre sus pacientes", async () => {
		const doctor = await createSessionDoctor();
		const student = await createStudent();
		const stranger = await createStudent();
		await rename(student.id, "Zoé", "Ñahui Ficticia", "nahui ficticia zoe");
		await rename(stranger.id, "Zoé", "Ajena Ficticia", "ajena ficticia zoe");
		await attention(doctor, student, 30);
		await env.DB.prepare("UPDATE usuario SET status = 'inactive' WHERE id = ?").bind(student.id).run();

		const [found] = await search(doctor, "ZOÉ ñahui");
		expect(found).toMatchObject({ id: student.id, fullName: "Zoé Ñahui Ficticia" });
		expect((await search(doctor, found!.studentCode)).map((item) => item.id)).toEqual([student.id]);
		expect((await search(doctor, "zoe")).map((item) => item.id)).toEqual([student.id]);
		expect(await search(doctor, "%")).toEqual([]);
	});

	it("muestra como máximo 20", async () => {
		const doctor = await createSessionDoctor();
		for (let index = 0; index < 21; index += 1) await attention(doctor, await createStudent(), index + 1);
		expect(await search(doctor, "")).toHaveLength(20);
	});

	it("abre el historial completo, de todas las especialidades, y deja registro", async () => {
		const doctor = await createSessionDoctor();
		const other = await createSessionDoctor();
		const student = await createStudent();
		await attention(doctor, student, 5);
		const theirs = await attention(other, student, 3);
		const record = await json<ClinicalRecord>(await apiFetch(`/doctor/patients/${student.id}/record`, { cookie: doctor.cookie }));
		expect(record.counts.consultations).toBe(2);
		expect(record.consultations[0]).toMatchObject({ id: theirs, actions: { canAddAddendum: false } });
		expect(record.consultations[1]!.actions.canAddAddendum).toBe(true);
		expect(await auditRows(doctor.id)).toMatchObject([{ action: "viewed", resource_type: "record", estudiante_id: student.id }]);
	});

	it("si no se puede registrar el acceso, no entrega datos", async () => {
		const doctor = await createSessionDoctor();
		const student = await createStudent();
		await attention(doctor, student, 2);
		await env.DB.prepare(
			"CREATE TRIGGER prueba_sin_auditoria BEFORE INSERT ON auditoria_clinica BEGIN SELECT RAISE(ABORT, 'sin auditoría'); END",
		).run();
		const response = await apiFetch(`/doctor/patients/${student.id}/record`, { cookie: doctor.cookie });
		await env.DB.prepare("DROP TRIGGER prueba_sin_auditoria").run();
		expect(response.status).toBe(500);
		expect(await response.text()).not.toContain("Síntoma");
	});
});
