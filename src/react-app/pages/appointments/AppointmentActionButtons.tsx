/** Acciones disponibles según el estado de la cita; las calcula el servidor. */
import type { Appointment } from "@shared/appointments";
import { useState } from "react";
import { Button } from "../../components/Button";
import { CancelDialog } from "./CancelDialog";
import { RescheduleDialog } from "./RescheduleDialog";

export function AppointmentActionButtons({ appointment }: { appointment: Appointment }) {
	const [open, setOpen] = useState<"cancel" | "reschedule">();
	const close = () => setOpen(undefined);
	return (
		<>
			{/* Con penalidad se abre igualmente para explicar el motivo y la fecha (FR-022). */}
			{appointment.actions.canCancel && (
				<Button variant="secondary" className="px-3 py-2 text-sm" onClick={() => setOpen("reschedule")}>
					Reprogramar
				</Button>
			)}
			{appointment.actions.canCancel && (
				<Button variant="ghost" className="px-3 py-2 text-sm" onClick={() => setOpen("cancel")}>
					Cancelar
				</Button>
			)}
			{open === "cancel" && <CancelDialog appointment={appointment} onClose={close} />}
			{open === "reschedule" && <RescheduleDialog appointment={appointment} onClose={close} />}
		</>
	);
}
