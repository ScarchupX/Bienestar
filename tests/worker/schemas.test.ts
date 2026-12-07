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
