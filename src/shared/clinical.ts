/** Reglas, límites, etiquetas y tipos clínicos compartidos (feature 003; contracts/). */
import type { AppointmentStatus } from "./appointments";
import { addLimaDays, DAY_MS, limaToUtc, utcToLimaParts } from "./datetime";

/** Plazo de registro tardío, receta complementaria y anulación (FR-036). */
export const RECORD_DAYS = 3;
/** RN06: tolerancia antes de poder marcar la inasistencia. */
export const NO_SHOW_TOLERANCE_MS = 10 * 60_000;

export function limaDateOf(ms: number): string {
	return utcToLimaParts(ms).date;
}

export function isSameLimaDay(a: number, b: number): boolean {
	return limaDateOf(a) === limaDateOf(b);
}

/** Primer instante fuera del plazo: 00:00 de Lima del cuarto día posterior a la referencia. */
export function deadlineAfter(reference: number): number {
	return limaToUtc(addLimaDays(limaDateOf(reference), RECORD_DAYS + 1));
}

export function noShowAllowedAt(startsAt: number): number {
	return startsAt + NO_SHOW_TOLERANCE_MS;
}

/** Registrado un día de Lima posterior al de la cita (FR-003a). */
export function isLateRecord(startsAt: number, at: number): boolean {
	return limaDateOf(at) > limaDateOf(startsAt);
}

export function restEndsAt(startsAt: number): number {
	return startsAt + DAY_MS;
}

/** Índice de masa corporal con un decimal; no se guarda. */
export function bmi(weightKg: number | null | undefined, heightCm: number | null | undefined): number | null {
	if (!weightKg || !heightCm) return null;
	return Math.round((weightKg / (heightCm / 100) ** 2) * 10) / 10;
}

/** Rangos posibles de las constantes vitales (FR-009). `decimals`: un decimal admitido. */
export const VITAL_FIELDS = {
	bpSystolic: { label: "Presión sistólica", unit: "mmHg", min: 60, max: 250, decimals: false },
	bpDiastolic: { label: "Presión diastólica", unit: "mmHg", min: 30, max: 150, decimals: false },
	heartRate: { label: "Frecuencia cardiaca", unit: "lpm", min: 30, max: 220, decimals: false },
	respiratoryRate: { label: "Frecuencia respiratoria", unit: "rpm", min: 5, max: 60, decimals: false },
	temperature: { label: "Temperatura", unit: "°C", min: 34, max: 43, decimals: true },
	oxygenSaturation: { label: "Saturación de oxígeno", unit: "%", min: 50, max: 100, decimals: false },
	weight: { label: "Peso", unit: "kg", min: 20, max: 300, decimals: true },
	height: { label: "Talla", unit: "cm", min: 100, max: 230, decimals: false },
} as const;

export type VitalKey = keyof typeof VITAL_FIELDS;
export type Vitals = Partial<Record<VitalKey, number | null>>;

export const TEXT_LIMIT = 2000;
export const ITEM_LIMIT = 10;

export const DIAGNOSIS_TYPE_LABELS = { presumptive: "Presuntivo", definitive: "Definitivo" } as const;
export type DiagnosisType = keyof typeof DIAGNOSIS_TYPE_LABELS;

export const PRESCRIPTION_KIND_LABELS = { primary: "Receta", complementary: "Receta complementaria" } as const;
export type PrescriptionKind = keyof typeof PRESCRIPTION_KIND_LABELS;

export const BLOOD_TYPES = ["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"] as const;
export const RISK_LABELS = { low: "Bajo", moderate: "Moderado", high: "Alto" } as const;
export const VACCINATION_LABELS = { complete: "Completa", incomplete: "Incompleta" } as const;
export const NOT_RECORDED = "No registrado";

export interface AgendaActions {
	canMarkArrival: boolean;
	canUndoArrival: boolean;
	canMarkNoShow: boolean;
	noShowAllowedAt: number | null;
	canUndoNoShow: boolean;
	canAttend: boolean;
}

export interface PersonRef {
	id: string;
	fullName: string;
	initials: string;
	studentCode: string;
}

export interface DoctorAppointment {
	id: string;
	code: string;
	status: AppointmentStatus;
	startsAt: number;
	student: PersonRef;
	reason: string | null;
	arrivedAt: number | null;
	lateRecord: boolean;
	overdue: boolean;
	hasConsultation: boolean;
	actions: AgendaActions;
}

export interface AgendaSlot {
	startsAt: number;
	endsAt: number;
	state: "free" | "booked" | "closed";
	closureReason: string | null;
	appointments: DoctorAppointment[];
}

export interface AgendaDay {
	date: string;
	slots: AgendaSlot[];
}

/** Lunes a sábado, cada día con sus horarios (feature 005: FR-012). */
export interface AgendaWeek {
	weekStart: string;
	days: AgendaDay[];
}

export interface Medication {
	id: string;
	name: string;
	presentation: string;
	lowStock: boolean;
	expired: boolean;
}

export interface ClinicalCatalogs {
	diagnoses: { code: string; description: string }[];
	medications: Medication[];
}

export interface Patient extends PersonRef {
	school: string;
	recordNumber: string;
}

export interface DiagnosisInput {
	code?: string;
	type?: DiagnosisType;
}

export interface PrescriptionItemDraft {
	medicationId?: string;
	dose?: string;
	frequency?: string;
	duration?: string;
	quantity?: number | null;
}

/** Contenido de la ficha tal como se está escribiendo. */
export interface ConsultationDraft {
	vitals?: Vitals;
	symptoms?: string;
	physicalExam?: string;
	primaryDiagnosis?: DiagnosisInput;
	secondaryDiagnosis?: DiagnosisInput;
	instructions?: string;
	treatmentDays?: number | null;
	prescriptionItems?: PrescriptionItemDraft[];
	observations?: string;
	restCertificate?: boolean;
}

export interface AttentionForm {
	appointmentId: string;
	appointmentCode: string;
	startsAt: number;
	arrivedAt: number;
	lateRecord: boolean;
	bookingReason: string | null;
	student: Patient;
	draft: { content: ConsultationDraft; version: number; updatedAt: number } | null;
}

export interface CodeRef {
	id: string;
	code: string;
}

export interface SavedConsultation {
	consultationId: string;
	prescription: CodeRef | null;
	restCertificate: CodeRef | null;
}

export interface PrintDoctor {
	fullName: string;
	specialty: string;
	licenseNumber: string;
}

export interface PrescriptionItem {
	medicationId: string;
	name: string;
	presentation: string;
	dose: string;
	frequency: string;
	duration: string;
	quantity: number;
}

export type DispenseStatus = "pending" | "partial" | "complete";
export const DISPENSE_STATUS_LABELS: Record<DispenseStatus, string> = {
	pending: "Pendiente",
	partial: "Dispensada parcialmente",
	complete: "Dispensada",
};

export function dispenseStatusOf(items: { quantity: number; delivered: number }[]): DispenseStatus {
	if (items.every((item) => item.delivered === 0)) return "pending";
	return items.every((item) => item.delivered >= item.quantity) ? "complete" : "partial";
}

export interface Prescription {
	id: string;
	code: string;
	kind: PrescriptionKind;
	issuedAt: number;
	doctor: PrintDoctor;
	items: PrescriptionItem[];
	annulment: { at: number; reason: string } | null;
	canAnnul: boolean;
	dispenseStatus: DispenseStatus;
}

export interface PrintablePrescription extends Prescription {
	student: { fullName: string; studentCode: string };
	recordNumber: string;
	appointmentCode: string;
}

export interface PrintableCertificate {
	id: string;
	code: string;
	issuedAt: number;
	startsAt: number;
	endsAt: number;
	student: { fullName: string; studentCode: string };
	doctor: PrintDoctor;
}

export interface Addendum {
	id: string;
	text: string;
	authorName: string;
	createdAt: number;
	kind: "manual" | "prescription_issued" | "prescription_annulled";
}

export interface Consultation {
	id: string;
	appointmentCode: string;
	specialty: string;
	doctor: { fullName: string; licenseNumber: string };
	startsAt: number;
	registeredAt: number;
	lateRecord: boolean;
	vitals: Vitals | null;
	symptoms: string;
	physicalExam: string | null;
	diagnoses: { rank: "primary" | "secondary"; code: string; description: string; type: DiagnosisType }[];
	instructions: string | null;
	treatmentDays: number | null;
	observations: string;
	prescriptions: Prescription[];
	restCertificate: CodeRef | null;
	addenda: Addendum[];
	actions: { canAddAddendum: boolean; canAddPrescription: boolean };
}

export interface AntecedentFields {
	bloodType: (typeof BLOOD_TYPES)[number] | null;
	allergies: string | null;
	clinicalRisk: keyof typeof RISK_LABELS | null;
	riskNote: string | null;
	vaccination: keyof typeof VACCINATION_LABELS | null;
	vaccinationNote: string | null;
}

export interface Antecedents extends AntecedentFields {
	version: number;
	updatedAt: number | null;
	updatedByName: string | null;
}

export interface ClinicalRecord {
	patient: Patient;
	antecedents: Antecedents;
	counts: { consultations: number; prescriptions: number };
	consultations: Consultation[];
	meta: { page: number; pageSize: number; total: number; totalPages: number };
}
