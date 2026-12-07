/** Cancelación de una cita (CU-06; FR-023, FR-024, FR-026). Se monta mientras está abierto. */
import { CANCELLATION_LIMIT, type Appointment } from "@shared/appointments";
import { formatDateTime } from "@shared/datetime";
import { cancelInput } from "@shared/schemas/appointments";
import { useState } from "react";
import { useCancelAppointment } from "../../api/appointments";
import { Button } from "../../components/Button";
import { Dialog } from "../../components/Dialog";
import { TextAreaField } from "../../components/TextAreaField";
import { useToast } from "../../components/Toast";

export function CancelDialog({ appointment, onClose }: { appointment: Appointment; onClose: () => void }) {
	const [reason, setReason] = useState("");
	const [error, setError] = useState<string>();
	const cancel = useCancelAppointment();
	const toast = useToast();
	const { wouldBeLate, cancellationsThisCycle } = appointment.actions;
	const counts = appointment.status === "scheduled";

	function submit() {
		const input = { reason, version: appointment.version, acknowledgeLate: wouldBeLate };
		const parsed = cancelInput.safeParse(input);
		if (!parsed.success) {
			setError("Escribe un motivo de entre 5 y 300 caracteres.");
			return;
		}
		setError(undefined);
		cancel.mutate(
			{ id: appointment.id, input: parsed.data },
			{
				onSuccess: () => {
					toast.show(`Cita ${appointment.code} cancelada.`);
					onClose();
				},
			},
		);
	}

	return (
		<Dialog
			open
			title="Cancelar cita"
			description={`${appointment.code} · ${appointment.specialty.name} · ${formatDateTime(appointment.startsAt)}`}
			onClose={onClose}
			footer={
				<>
					<Button variant="secondary" onClick={onClose}>
						Volver
					</Button>
					<Button variant="danger" onClick={submit} loading={cancel.isPending}>
						Cancelar cita
					</Button>
				</>
			}
		>
			<div className="space-y-3">
				{wouldBeLate && (
					<p className="rounded-lg bg-advertencia-fondo px-3 py-2 text-sm text-advertencia-texto">
						Faltan menos de 24 horas: se registrará como cancelación tardía.
					</p>
				)}
				{counts && cancellationsThisCycle >= CANCELLATION_LIMIT && (
					<p className="rounded-lg bg-advertencia-fondo px-3 py-2 text-sm text-advertencia-texto">
						Ya registras {cancellationsThisCycle} cancelaciones en este ciclo académico; el límite es {CANCELLATION_LIMIT}.
					</p>
				)}
				<TextAreaField
					label="Motivo de la cancelación"
					required
					data-autofocus
					value={reason}
					maxLength={300}
					error={error}
					hint="Entre 5 y 300 caracteres."
					onChange={(event) => setReason(event.target.value)}
				/>
				{cancel.isError && (
					<p role="alert" className="rounded-lg bg-chip-alerta px-3 py-2 text-sm text-guinda-800">
						{cancel.error.message}
					</p>
				)}
			</div>
		</Dialog>
	);
}
