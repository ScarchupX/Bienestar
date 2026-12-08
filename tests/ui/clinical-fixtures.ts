/** Consulta y receta ficticias para las pruebas de interfaz. */
import type { Consultation, Prescription, PrintablePrescription } from "@shared/clinical";

const DOCTOR = { fullName: "Mario Ficticio Rojas", specialty: "Medicina General", licenseNumber: "12345" };
const AT = Date.UTC(2026, 11, 8, 15);

export const PRESCRIPTION: Prescription = {
	id: "rec-1",
	code: "R-2026-00001",
	kind: "primary",
	issuedAt: AT,
	doctor: DOCTOR,
	items: [
		{
			medicationId: "med-par",
			name: "Paracetamol ficticio",
			presentation: "Tableta 500 mg",
			dose: "1 tableta",
			frequency: "cada 8 horas",
			duration: "3 días",
			quantity: 9,
		},
	],
	annulment: null,
	canAnnul: true,
};

export const CONSULTATION: Consultation = {
	id: "k1",
	appointmentCode: "C-2026-00001",
	specialty: "Medicina General",
	doctor: { fullName: DOCTOR.fullName, licenseNumber: DOCTOR.licenseNumber },
	startsAt: AT,
	registeredAt: AT,
	lateRecord: false,
	vitals: { temperature: 36.8, weight: 60, height: 165 },
	symptoms: "Síntoma ficticio",
	physicalExam: null,
	diagnoses: [{ rank: "primary", code: "J02", description: "Faringitis aguda", type: "definitive" }],
	instructions: "Indicación ficticia",
	treatmentDays: 3,
	observations: "Observación ficticia",
	prescriptions: [PRESCRIPTION],
	restCertificate: { id: "d1", code: "DM-2026-00001" },
	addenda: [],
	actions: { canAddAddendum: true, canAddPrescription: true },
};

export const PRINTABLE: PrintablePrescription = {
	...PRESCRIPTION,
	student: { fullName: "Ana Ficticia Ramos", studentCode: "20260001" },
	recordNumber: "HC-2026-0001",
	appointmentCode: "C-2026-00001",
	primaryDiagnosis: { code: "J02", description: "Faringitis aguda" },
};
