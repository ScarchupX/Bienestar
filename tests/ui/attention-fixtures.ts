/** Datos ficticios de la ficha de atención. */
import type { AttentionForm, ClinicalCatalogs } from "@shared/clinical";

export const SESSION = {
	user: {
		id: "med-1",
		email: "medico.demo@unsch.edu.pe",
		role: "doctor",
		roleLabel: "Médico",
		firstNames: "Mario",
		lastNames: "Ficticio Rojas",
		initials: "FR",
		subtitle: "Medicina General",
		code: "CMP 12345",
	},
	homePath: "/inicio",
};

export const CATALOGS: ClinicalCatalogs = {
	diagnoses: [
		{ code: "J02", description: "Faringitis aguda" },
		{ code: "N39.0", description: "Infección urinaria" },
	],
	medications: [
		{ id: "med-par", name: "Paracetamol ficticio", presentation: "Tableta 500 mg", lowStock: false, expired: false },
		{ id: "med-low", name: "Loratadina ficticia", presentation: "Tableta 10 mg", lowStock: true, expired: false },
		{ id: "med-old", name: "Jarabe vencido ficticio", presentation: "Frasco", lowStock: false, expired: true },
	],
};

export const FORM: AttentionForm = {
	appointmentId: "cit-1",
	appointmentCode: "C-2026-00001",
	startsAt: Date.UTC(2026, 11, 8, 15),
	arrivedAt: Date.UTC(2026, 11, 8, 14, 55),
	lateRecord: false,
	bookingReason: "Dolor de garganta ficticio",
	student: {
		id: "est-1",
		fullName: "Ana Ficticia Ramos",
		initials: "FR",
		studentCode: "20260001",
		school: "Ingeniería de Sistemas",
		recordNumber: "HC-2026-0001",
	},
	draft: null,
};
