/** Citas que una operación dejaría en "Reprogramación requerida" (FR-012). Nunca muestra el motivo de consulta. */
import type { AffectedAppointment } from "@shared/appointments";
import { formatDateTime } from "@shared/datetime";
import { shortReasonSchema } from "@shared/schemas/schedules";
import { useState } from "react";
import { Button } from "../../components/Button";
import { Dialog } from "../../components/Dialog";
import { TextAreaField } from "../../components/TextAreaField";

export function AffectedAppointmentsDialog({
	affected,
	fixedReason,
	onConfirm,
	onClose,
	loading = false,
	error,
}: {
	affected: AffectedAppointment[];
	/** Motivo ya definido por la operación; si falta, se pide aquí. */
	fixedReason?: string;
	onConfirm: (confirmedAppointmentIds: string[], reason: string) => void;
	onClose: () => void;
	loading?: boolean;
	error?: string | null;
}) {
	const [reason, setReason] = useState("");
	const [invalid, setInvalid] = useState<string>();

	function confirm() {
		const value = (fixedReason ?? reason).trim();
		if (!fixedReason && !shortReasonSchema.safeParse(value).success) {
			setInvalid("Escribe un motivo de entre 5 y 200 caracteres.");
			return;
		}
		onConfirm(
			affected.map((item) => item.id),
			value,
		);
	}

	return (
		<Dialog
			open
			size="lg"
			title={affected.length === 1 ? "Hay 1 cita afectada" : `Hay ${affected.length} citas afectadas`}
			description='Al confirmar, la operación se aplica y estas citas quedan en "Reprogramación requerida".'
			onClose={onClose}
			footer={
				<>
					<Button variant="secondary" onClick={onClose}>
						Volver
					</Button>
					<Button variant="danger" loading={loading} onClick={confirm}>
						Confirmar y aplicar
					</Button>
				</>
			}
		>
			<div className="space-y-4">
				<ul className="divide-y divide-texto/10 rounded-lg bg-superficie-sutil px-3 text-sm">
					{affected.map((item) => (
						<li key={item.id} className="py-2">
							<p className="font-semibold text-texto">
								{item.studentName} · {item.studentCode}
							</p>
							<p className="text-texto-secundario">
								{item.code} · {formatDateTime(item.startsAt)}
							</p>
						</li>
					))}
				</ul>
				{fixedReason ? (
					<p className="text-sm text-texto">
						<strong>Motivo que verá el estudiante:</strong> {fixedReason}
					</p>
				) : (
					<TextAreaField
						label="Motivo que verá el estudiante"
						required
						maxLength={200}
						value={reason}
						error={invalid}
						onChange={(event) => setReason(event.target.value)}
					/>
				)}
				{error && (
					<p role="alert" className="rounded-lg bg-chip-alerta px-4 py-3 text-sm font-medium text-guinda-800">
						{error}
					</p>
				)}
			</div>
		</Dialog>
	);
}
