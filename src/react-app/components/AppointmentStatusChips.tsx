/** Estado de una cita: Programada guinda, Atendida verde, Cancelada rojo claro, Inasistencia ámbar. */
import { APPOINTMENT_STATUS_LABELS, type Appointment, type AppointmentStatus } from "@shared/appointments";
import { StatusChip } from "./StatusChip";

const TONES = {
	scheduled: "brand",
	attended: "success",
	cancelled: "danger",
	no_show: "warning",
	reschedule_required: "warning",
} as const satisfies Record<AppointmentStatus, string>;

export function AppointmentStatusChips({ appointment }: { appointment: Appointment }) {
	return (
		<>
			<StatusChip
				label={appointment.justified ? "Inasistencia justificada" : APPOINTMENT_STATUS_LABELS[appointment.status]}
				tone={appointment.justified ? "neutral" : TONES[appointment.status]}
				dot
			/>
			{appointment.rescheduled && <StatusChip label="Reprogramada" tone="neutral" />}
			{appointment.pendingRecord && <StatusChip label="Pendiente de registro" tone="neutral" />}
		</>
	);
}
