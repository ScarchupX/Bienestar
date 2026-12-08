/** Historial ficticio para las pruebas de interfaz. */
import type { ClinicalRecord } from "@shared/clinical";
import { CONSULTATION } from "./clinical-fixtures";

export const RECORD: ClinicalRecord = {
	patient: {
		id: "est-1",
		fullName: "Ana Ficticia Ramos",
		initials: "FR",
		studentCode: "20260001",
		school: "Ingeniería de Sistemas",
		recordNumber: "HC-2026-0001",
	},
	antecedents: {
		bloodType: "O+",
		allergies: null,
		clinicalRisk: null,
		riskNote: null,
		vaccination: null,
		vaccinationNote: null,
		version: 1,
		updatedAt: null,
		updatedByName: null,
	},
	counts: { consultations: 1, prescriptions: 1 },
	consultations: [{ ...CONSULTATION, lateRecord: true, actions: { canAddAddendum: false, canAddPrescription: false } }],
	meta: { page: 1, pageSize: 10, total: 1, totalPages: 1 },
};
