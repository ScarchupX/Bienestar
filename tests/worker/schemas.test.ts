import {
	addendumSchema,
	annulmentSchema,
	antecedentSchema,
	consultationDraftSchema,
	consultationMessage,
	consultationSchema,
} from "@shared/schemas/clinical";
import { addLimaDays, utcToLimaParts } from "@shared/datetime";
import {
	dispenseInput,
	lotInput,
	medicationInput,
	medicationUpdateInput,
	prescriptionLookupInput,
	reportQuery,
	resolutionInput,
	writeoffInput,
} from "@shared/schemas/dbu";
import { describe, expect, it } from "vitest";
import { MESSAGES, emailSchema, fieldErrors, newPasswordSchema } from "@shared/schemas/common";
import { loginInput, setPasswordInput } from "@shared/schemas/auth";
import { bookInput, cancelInput } from "@shared/schemas/appointments";
import { closureInput, scheduleInput } from "@shared/schemas/schedules";
import { changePasswordInput, notificationPreferencesInput, updateProfileInput } from "@shared/schemas/profile";
import { changeStatusInput, createUserInput, updateUserInput } from "@shared/schemas/users";

function errorsOf(result: { success: boolean; error?: unknown }) {
	if (result.success) return {};
	return fieldErrors(result.error as Parameters<typeof fieldErrors>[0]);
}

const baseStudent = {
	role: "student",
	firstNames: "Ana Lucía",
	lastNames: "Quispe Huamán",
	dni: "12345678",
	email: "ana.quispe@unsch.edu.pe",
	studentCode: "20240001",
	schoolId: "esc-sistemas",
};

describe("esquemas compartidos (data-model, Validaciones compartidas)", () => {
	it("correo: recorta espacios, pasa a minúsculas y exige @unsch.edu.pe", () => {
		expect(emailSchema.parse("  Ana.Quispe@UNSCH.edu.pe ")).toBe("ana.quispe@unsch.edu.pe");
		const result = emailSchema.safeParse("ana@gmail.com");
		expect(result.success).toBe(false);
		expect(result.error?.issues[0]?.message).toBe(MESSAGES.email);
		expect(MESSAGES.email).toBe("Ingresa un correo institucional @unsch.edu.pe.");
	});

	it("contraseña nueva: 8–128 caracteres, al menos una letra y un número", () => {
		const message = "La contraseña debe tener al menos 8 caracteres, con letras y números.";
		expect(MESSAGES.password).toBe(message);
		for (const bad of ["abc123", "solamenteletras", "12345678", "a1".repeat(65)]) {
			const result = newPasswordSchema.safeParse(bad);
			expect(result.success, bad).toBe(false);
			expect(result.error?.issues[0]?.message).toBe(message);
		}
		expect(newPasswordSchema.safeParse("Bienestar2026").success).toBe(true);
	});

	it("confirmación igual a la contraseña nueva", () => {
		const result = setPasswordInput.safeParse({
			token: "x".repeat(43),
			password: "Bienestar2026",
			passwordConfirmation: "Bienestar2027",
		});
		expect(errorsOf(result)).toEqual({ passwordConfirmation: "Las contraseñas no coinciden." });
	});

	it("DNI, teléfono, código de estudiante, CMP y motivo con sus mensajes exactos", () => {
		expect(errorsOf(createUserInput.safeParse({ ...baseStudent, dni: "1234567" }))).toEqual({
			dni: "El DNI debe tener 8 dígitos.",
		});
		expect(errorsOf(updateProfileInput.safeParse({ phone: "812345678" }))).toEqual({
			phone: "Ingresa un celular de 9 dígitos que empiece por 9.",
		});
		expect(updateProfileInput.safeParse({ phone: "912345678" }).success).toBe(true);
		expect(updateProfileInput.safeParse({ phone: null }).success).toBe(true);
		expect(errorsOf(createUserInput.safeParse({ ...baseStudent, studentCode: "123" }))).toEqual({
			studentCode: "El código de estudiante debe tener 8 dígitos.",
		});
		const doctor = {
			role: "doctor",
			firstNames: "Carlos",
			lastNames: "Mendoza",
			dni: "87654321",
			email: "carlos.mendoza@unsch.edu.pe",
			specialtyId: "esp-medicina",
		};
		expect(errorsOf(createUserInput.safeParse({ ...doctor, cmp: "123" }))).toEqual({
			cmp: "El número de colegiatura CMP debe tener entre 4 y 6 dígitos.",
		});
		expect(createUserInput.safeParse({ ...doctor, cmp: "48215" }).success).toBe(true);
		expect(errorsOf(changeStatusInput.safeParse({ status: "suspended", reason: "abc", version: 1 }))).toEqual({
			reason: "Indica el motivo (mínimo 5 caracteres).",
		});
		expect(errorsOf(changeStatusInput.safeParse({ status: "inactive", version: 1 }))).toEqual({
			reason: "Indica el motivo (mínimo 5 caracteres).",
		});
		expect(changeStatusInput.safeParse({ status: "active", version: 1 }).success).toBe(true);
	});

	it("crear usuario: el esquema depende del rol", () => {
		expect(createUserInput.safeParse(baseStudent).success).toBe(true);
		const missing = errorsOf(createUserInput.safeParse({ ...baseStudent, schoolId: undefined }));
		expect(Object.keys(missing)).toEqual(["schoolId"]);
		expect(createUserInput.safeParse({ ...baseStudent, role: "pharmacist" }).success).toBe(false);
		const admin = { ...baseStudent, role: "admin", position: "Jefa de la DBU" };
		expect(createUserInput.safeParse(admin).success).toBe(true);
	});

	it("editar usuario rechaza el campo role", () => {
		expect(updateUserInput.safeParse({ version: 1, role: "admin" }).success).toBe(false);
		expect(updateUserInput.safeParse({ version: 1, firstNames: "Ana" }).success).toBe(true);
	});

	it("login normaliza el correo sin exigir el dominio (FR-002 responde 401, no 400)", () => {
		expect(loginInput.parse({ email: " X@Gmail.com ", password: "a" }).email).toBe("x@gmail.com");
	});

	it("cambio de contraseña: la nueva debe ser distinta de la actual", () => {
		const result = changePasswordInput.safeParse({
			currentPassword: "Bienestar2026",
			newPassword: "Bienestar2026",
			newPasswordConfirmation: "Bienestar2026",
		});
		expect(errorsOf(result)).toEqual({ newPassword: "La nueva contraseña debe ser distinta de la actual." });
	});

	it("preferencias: exactamente los 5 tipos", () => {
		const all = [
			"appointment_booked",
			"appointment_cancelled",
			"appointment_rescheduled",
			"appointment_reminder",
			"penalty",
		].map((type) => ({ type, emailEnabled: true }));
		expect(notificationPreferencesInput.safeParse({ preferences: all }).success).toBe(true);
		expect(notificationPreferencesInput.safeParse({ preferences: all.slice(0, 4) }).success).toBe(false);
		expect(
			notificationPreferencesInput.safeParse({ preferences: [...all.slice(0, 4), { type: "other", emailEnabled: true }] })
				.success,
		).toBe(false);
	});
});

describe("esquemas de agenda y citas (feature 002)", () => {
	const schedule = {
		doctorId: "m1",
		roomId: "c1",
		weekdays: [1, 3],
		shift: "morning",
		startTime: "08:00",
		endTime: "12:00",
		validFrom: "2026-12-07",
		validTo: "2027-01-31",
	};

	it("programación: días 1–6 sin repetir y horas en punto o y media", () => {
		expect(scheduleInput.safeParse(schedule).success).toBe(true);
		for (const weekdays of [[], [7], [0], [1, 1]]) {
			expect(errorsOf(scheduleInput.safeParse({ ...schedule, weekdays }))).toHaveProperty("weekdays");
		}
		expect(errorsOf(scheduleInput.safeParse({ ...schedule, startTime: "08:15" }))).toHaveProperty("startTime");
		expect(errorsOf(scheduleInput.safeParse({ ...schedule, endTime: "08:00" }))).toHaveProperty("endTime");
		expect(errorsOf(scheduleInput.safeParse({ ...schedule, endTime: "13:30" }))).toHaveProperty("endTime");
		expect(errorsOf(scheduleInput.safeParse({ ...schedule, shift: "afternoon" }))).toHaveProperty("startTime");
		expect(errorsOf(scheduleInput.safeParse({ ...schedule, validTo: "2026-12-06" }))).toHaveProperty("validTo");
		expect(errorsOf(scheduleInput.safeParse({ ...schedule, validFrom: "2026-02-30" }))).toHaveProperty("validFrom");
	});

	it("reserva: aceptación obligatoria y motivo opcional de máximo 300", () => {
		expect(bookInput.parse({ blockId: "b1", acceptRules: true, reason: "  " }).reason).toBeNull();
		expect(bookInput.safeParse({ blockId: "b1", acceptRules: false }).success).toBe(false);
		expect(bookInput.safeParse({ blockId: "b1" }).success).toBe(false);
		expect(bookInput.safeParse({ blockId: "b1", acceptRules: true, reason: "a".repeat(300) }).success).toBe(true);
		expect(errorsOf(bookInput.safeParse({ blockId: "b1", acceptRules: true, reason: "a".repeat(301) }))).toHaveProperty("reason");
	});

	it("cancelación: motivo de 5 a 300 caracteres", () => {
		const base = { version: 1, acknowledgeLate: false };
		expect(cancelInput.safeParse({ ...base, reason: "Viaje" }).success).toBe(true);
		expect(errorsOf(cancelInput.safeParse({ ...base, reason: "  no " }))).toHaveProperty("reason");
		expect(errorsOf(cancelInput.safeParse({ ...base, reason: "a".repeat(301) }))).toHaveProperty("reason");
	});

	it("cierre y confirmación: motivos de 5 a 200 y lista de citas confirmadas", () => {
		const closure = { date: "2026-12-09", reason: "Feriado" };
		expect(closureInput.safeParse(closure).success).toBe(true);
		expect(errorsOf(closureInput.safeParse({ ...closure, reason: "a".repeat(201) }))).toHaveProperty("reason");
		expect(errorsOf(closureInput.safeParse({ ...closure, reason: "no" }))).toHaveProperty("reason");
		expect(errorsOf(closureInput.safeParse({ ...closure, affectedReason: "no" }))).toHaveProperty("affectedReason");
		expect(errorsOf(closureInput.safeParse({ ...closure, from: "09:00", to: "09:00" }))).toHaveProperty("to");
		expect(closureInput.safeParse({ ...closure, confirmedAppointmentIds: ["a"] }).success).toBe(true);
		expect(closureInput.safeParse({ ...closure, confirmedAppointmentIds: [1] }).success).toBe(false);
	});
});

describe("ficha clínica (FR-009 a FR-025)", () => {
	const valid = {
		symptoms: "Tos",
		observations: "Reposo",
		primaryDiagnosis: { code: "J00", type: "definitive" },
	};
	const errors = (input: unknown) => {
		const result = consultationSchema.safeParse(input);
		return result.success ? {} : fieldErrors(result.error);
	};
	const item = { medicationId: "m1", dose: "1", frequency: "c/8 h", duration: "3 días", quantity: 9 };

	it("acepta la ficha mínima y completa", () => {
		expect(errors(valid)).toEqual({});
		expect(
			errors({
				...valid,
				vitals: { bpSystolic: 120, bpDiastolic: 80, temperature: 36.7, weight: 60.5, height: 170 },
				instructions: "Tomar",
				treatmentDays: 365,
				prescriptionItems: [item],
			}),
		).toEqual({});
	});

	it.each([
		["bpSystolic", 59],
		["heartRate", 221],
		["respiratoryRate", 4],
		["temperature", 43.1],
		["temperature", 36.75],
		["oxygenSaturation", 101],
		["weight", 19],
		["height", 231],
		["heartRate", 70.5],
	])("rechaza %s = %s", (key, value) => {
		expect(Object.keys(errors({ ...valid, vitals: { [key]: value } }))).toContain(`vitals.${key}`);
	});

	it("exige ambas presiones y la sistólica mayor", () => {
		expect(errors({ ...valid, vitals: { bpSystolic: 120 } })).toHaveProperty(["vitals.bpDiastolic"]);
		expect(errors({ ...valid, vitals: { bpSystolic: 80, bpDiastolic: 80 } })).toHaveProperty(["vitals.bpSystolic"]);
	});

	it("señala todos los pendientes y respeta el orden del mensaje general", () => {
		const all = errors({ prescriptionItems: [item] });
		expect(Object.keys(all)).toEqual(expect.arrayContaining(["symptoms", "observations", "primaryDiagnosis", "instructions"]));
		expect(consultationMessage(all)).toBe("Faltan completar síntomas u observaciones");
		expect(consultationMessage(errors({ symptoms: "a", observations: "b" }))).toBe("Selecciona el diagnóstico principal (CIE-10)");
		expect(consultationMessage(errors({ ...valid, prescriptionItems: [item] }))).toBe("Faltan las indicaciones del tratamiento");
	});

	it("rechaza secundario igual, diagnóstico sin tipo, textos largos y receta inválida", () => {
		expect(errors({ ...valid, secondaryDiagnosis: { code: "J00", type: "definitive" } })).toHaveProperty("secondaryDiagnosis");
		expect(errors({ ...valid, primaryDiagnosis: { code: "J00" } })).toHaveProperty(["primaryDiagnosis.type"]);
		expect(errors({ ...valid, physicalExam: "x".repeat(2001) })).toHaveProperty("physicalExam");
		expect(errors({ ...valid, treatmentDays: 0 })).toHaveProperty("treatmentDays");
		const withItems = (items: unknown[]) => errors({ ...valid, instructions: "x", prescriptionItems: items });
		expect(withItems([item, item])).toHaveProperty("prescriptionItems");
		expect(withItems([{ ...item, quantity: 1000 }])).toHaveProperty(["prescriptionItems.0.quantity"]);
		expect(withItems([{ ...item, dose: "x".repeat(101) }])).toHaveProperty(["prescriptionItems.0.dose"]);
		expect(withItems(Array.from({ length: 11 }, (_, i) => ({ ...item, medicationId: `m${i}` })))).toHaveProperty("prescriptionItems");
	});

	it("el borrador admite una ficha a medio escribir", () => {
		const draft = { vitals: { temperature: 3 }, prescriptionItems: [{ medicationId: "m1" }], primaryDiagnosis: { code: "J00" } };
		expect(consultationDraftSchema.safeParse(draft).success).toBe(true);
		expect(consultationDraftSchema.safeParse({ symptoms: "x".repeat(2001) }).success).toBe(false);
	});

	it("limita antecedentes, adendas y anulación", () => {
		const antecedents = { bloodType: "O+", allergies: "x".repeat(500), clinicalRisk: null, riskNote: null, vaccination: null, vaccinationNote: null, version: 1 };
		expect(antecedentSchema.safeParse(antecedents).success).toBe(true);
		expect(antecedentSchema.safeParse({ ...antecedents, allergies: "x".repeat(501) }).success).toBe(false);
		expect(antecedentSchema.safeParse({ ...antecedents, riskNote: "x".repeat(201) }).success).toBe(false);
		expect(addendumSchema.safeParse({ text: "abcd" }).success).toBe(false);
		expect(addendumSchema.safeParse({ text: "x".repeat(1001) }).success).toBe(false);
		expect(annulmentSchema.safeParse({ reason: "x".repeat(201) }).success).toBe(false);
	});
});

describe("feature 004: DBU", () => {
	const requestId = "3f2b0c1e-9a1d-4d7e-9c1a-0f0f0f0f0f0f";
	const tomorrow = addLimaDays(utcToLimaParts(Date.now()).date, 1);
	const today = utcToLimaParts(Date.now()).date;

	it("revocación y justificación piden de 10 a 500 caracteres", () => {
		for (const reason of ["corto", "         ", "x".repeat(501)]) expect(resolutionInput.safeParse({ reason }).success).toBe(false);
		expect(resolutionInput.safeParse({ reason: "Sustento médico presentado" }).success).toBe(true);
	});

	it("medicamento: datos obligatorios, stock mínimo entero no negativo y versión al editar", () => {
		const medication = { code: "MED-1", name: "Paracetamol", presentation: "Tableta", minStock: 0 };
		expect(medicationInput.safeParse(medication).success).toBe(true);
		expect(medicationInput.safeParse({ ...medication, minStock: -1 }).success).toBe(false);
		expect(medicationInput.safeParse({ ...medication, minStock: 1.5 }).success).toBe(false);
		expect(medicationInput.safeParse({ ...medication, name: " " }).success).toBe(false);
		expect(medicationUpdateInput.safeParse(medication).success).toBe(false);
		expect(medicationUpdateInput.safeParse({ ...medication, version: 1 }).success).toBe(true);
	});

	it("lote con cantidad positiva y vencimiento futuro; baja con motivo", () => {
		const lot = { requestId, number: "L-1", quantity: 1, expiresOn: tomorrow };
		expect(lotInput.safeParse(lot).success).toBe(true);
		expect(lotInput.safeParse({ ...lot, quantity: 0 }).success).toBe(false);
		expect(errorsOf(lotInput.safeParse({ ...lot, expiresOn: today }))).toHaveProperty("expiresOn");
		expect(writeoffInput.safeParse({ requestId, reason: " " }).success).toBe(false);
	});

	it("receta: dos códigos y entregas sin ítems repetidos ni cantidades en cero", () => {
		expect(prescriptionLookupInput.safeParse({ code: "R-2026-00001", studentCode: "20240001" }).success).toBe(true);
		expect(prescriptionLookupInput.safeParse({ code: "R-2026-00001" }).success).toBe(false);
		const dispense = { requestId, code: "R-2026-00001", studentCode: "20240001", items: [{ position: 1, quantity: 1 }] };
		expect(dispenseInput.safeParse(dispense).success).toBe(true);
		expect(dispenseInput.safeParse({ ...dispense, items: [] }).success).toBe(false);
		expect(dispenseInput.safeParse({ ...dispense, items: [{ position: 1, quantity: 0 }] }).success).toBe(false);
		expect(dispenseInput.safeParse({ ...dispense, items: [dispense.items[0], dispense.items[0]] }).success).toBe(false);
	});

	it("reportes: periodo en orden y de un año como máximo", () => {
		expect(reportQuery.safeParse({ from: "2026-01-01", to: "2026-12-31" }).success).toBe(true);
		expect(errorsOf(reportQuery.safeParse({ from: "2026-02-01", to: "2026-01-31" }))).toHaveProperty("to");
		expect(errorsOf(reportQuery.safeParse({ from: "2026-01-01", to: "2027-01-01" }))).toHaveProperty("to");
		expect(reportQuery.safeParse({ from: "2026-01-01" }).success).toBe(false);
	});
});
