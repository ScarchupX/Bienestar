/** Notificaciones (CU-11): tipos y texto en español, igual en la campana y en el correo. */
import { formatDate, formatTime } from "./datetime";

export type NotificationType =
	| "appointment_booked"
	| "appointment_cancelled"
	| "appointment_rescheduled"
	| "reschedule_required"
	| "appointment_reminder"
	| "penalty"
	| "penalty_revoked"
	| "email_failed";

export interface AppointmentNotice {
	patient: string;
	code: string;
	startsAt: number;
	doctor: string;
	specialty: string;
	room: string;
	dbuReason?: string | null;
}

export interface PenaltyNotice {
	patient: string;
	days: number;
	startsAt: number;
	endsAt: number;
}

export interface EmailFailedNotice {
	recipient: string;
	notificationType: NotificationType;
	error: string;
}

export type NotificationData = AppointmentNotice | PenaltyNotice | EmailFailedNotice;

export interface NotificationItem {
	id: string;
	type: NotificationType;
	title: string;
	message: string;
	createdAt: number;
	readAt: number | null;
}

export interface NotificationList {
	unread: number;
	items: NotificationItem[];
	meta: { page: number; pageSize: number; total: number; totalPages: number };
}

const TITLES: Record<NotificationType, string> = {
	appointment_booked: "Cita reservada",
	appointment_cancelled: "Cita cancelada",
	appointment_rescheduled: "Cita reprogramada",
	reschedule_required: "Tu cita requiere reprogramación",
	appointment_reminder: "Recordatorio de cita",
	penalty: "Penalidad por inasistencias",
	penalty_revoked: "Penalidad revocada",
	email_failed: "No se pudo enviar un correo",
};

const APPOINTMENT_INTROS: Partial<Record<NotificationType, string>> = {
	appointment_booked: "tu cita quedó reservada",
	appointment_cancelled: "se canceló tu cita",
	appointment_rescheduled: "tu cita fue reprogramada",
	reschedule_required: "debes reprogramar tu cita",
	appointment_reminder: "te recordamos tu cita",
};

export function renderNotification(type: NotificationType, data: NotificationData): { title: string; message: string } {
	const title = TITLES[type];
	if (type === "email_failed") {
		const { recipient, notificationType, error } = data as EmailFailedNotice;
		return { title, message: `El aviso «${TITLES[notificationType]}» para ${recipient} no se envió: ${error}` };
	}
	if (type === "penalty" || type === "penalty_revoked") {
		const { patient, days, startsAt, endsAt } = data as PenaltyNotice;
		// `endsAt` es exclusivo: se muestra el último día de suspensión (FR-002).
		const period = `del ${formatDate(startsAt)} al ${formatDate(endsAt - 1)}`;
		return {
			title,
			message:
				type === "penalty"
					? `${patient}, tus reservas quedan suspendidas ${days} días, ${period}, por inasistencias injustificadas.`
					: `${patient}, se revocó tu penalidad ${period}.`,
		};
	}
	const notice = data as AppointmentNotice;
	const reason = notice.dbuReason ? ` Motivo: ${notice.dbuReason.replace(/\.+$/, "")}.` : "";
	return {
		title,
		message:
			`${notice.patient}, ${APPOINTMENT_INTROS[type]}: ${notice.code}, ${notice.specialty} con ${notice.doctor}, ` +
			`el ${formatDate(notice.startsAt)} a las ${formatTime(notice.startsAt)}, consultorio ${notice.room}.${reason}`,
	};
}
