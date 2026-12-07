/** Cierre de un bloque, un rango, un día o un feriado (FR-007, FR-012). */
import type { AffectedAppointment } from "@shared/appointments";
import { formatTime, minuteToTime, utcToLimaParts } from "@shared/datetime";
import { fieldErrors } from "@shared/schemas/common";
import { closureInput, type ClosureInput } from "@shared/schemas/schedules";
import { useState, type FormEvent } from "react";
import { isApiError } from "../../api/client";
import { useCreateClosure } from "../../api/schedules";
import { Button } from "../../components/Button";
import { Dialog } from "../../components/Dialog";
import { SelectField } from "../../components/SelectField";
import { TextField } from "../../components/TextField";
import { useToast } from "../../components/Toast";
import { AffectedAppointmentsDialog } from "./AffectedAppointmentsDialog";

const HALF_HOURS = Array.from({ length: 49 }, (_, index) => minuteToTime(index * 30));

export function ClosureDialog({
	doctor,
	blockStartsAt,
	onClose,
}: {
	doctor?: { id: string; fullName: string };
	/** Bloque desde el que se abrió, para proponer fecha y horas. */
	blockStartsAt?: number;
	onClose: () => void;
}) {
	const block = blockStartsAt ? utcToLimaParts(blockStartsAt) : undefined;
	const [scope, setScope] = useState(doctor ? doctor.id : "");
	const [date, setDate] = useState(() => block?.date ?? utcToLimaParts(Date.now()).date);
	const [from, setFrom] = useState(blockStartsAt ? formatTime(blockStartsAt) : "");
	const [to, setTo] = useState(blockStartsAt ? formatTime(blockStartsAt + 30 * 60_000) : "");
	const [reason, setReason] = useState("");
	const [errors, setErrors] = useState<Record<string, string>>({});
	const [affected, setAffected] = useState<AffectedAppointment[]>();
	const create = useCreateClosure();
	const toast = useToast();
	const formId = "form-cierre";

	async function send(input: ClosureInput) {
		try {
			await create.mutateAsync(input);
			toast.show("Horarios cerrados.");
			onClose();
		} catch (error) {
			if (!isApiError(error)) return;
			if (error.code === "APPOINTMENTS_AFFECTED") setAffected(error.affected);
			else setErrors(error.fields);
		}
	}

	function parse(): ClosureInput | undefined {
		const parsed = closureInput.safeParse({
			doctorId: scope || undefined,
			date,
			from: from || undefined,
			to: to || undefined,
			reason,
		});
		setErrors(parsed.success ? {} : fieldErrors(parsed.error));
		return parsed.data;
	}

	function submit(event: FormEvent<HTMLFormElement>) {
		event.preventDefault();
		const input = parse();
		if (input) void send(input);
	}

	if (affected) {
		return (
			<AffectedAppointmentsDialog
				affected={affected}
				fixedReason={reason.trim()}
				loading={create.isPending}
				error={create.error && create.error.code !== "APPOINTMENTS_AFFECTED" ? create.error.message : null}
				onClose={() => {
					setAffected(undefined);
					create.reset();
				}}
				onConfirm={(confirmedAppointmentIds) => {
					const input = parse();
					if (input) void send({ ...input, confirmedAppointmentIds });
				}}
			/>
		);
	}

	return (
		<Dialog
			open
			title="Cerrar horarios"
			description="Los bloques cerrados dejan de ofrecerse. Sin horas se cierra el día completo."
			onClose={onClose}
			footer={
				<>
					<Button variant="secondary" onClick={onClose}>
						Volver
					</Button>
					<Button type="submit" form={formId} loading={create.isPending}>
						Cerrar horarios
					</Button>
				</>
			}
		>
			<form id={formId} noValidate onSubmit={submit} className="grid gap-4 sm:grid-cols-2">
				<SelectField label="Alcance" className="sm:col-span-2" value={scope} error={errors.doctorId} onChange={(e) => setScope(e.target.value)}>
					{doctor && <option value={doctor.id}>{doctor.fullName}</option>}
					<option value="">Todos los médicos (feriado)</option>
				</SelectField>
				<TextField label="Fecha" type="date" required className="sm:col-span-2" value={date} error={errors.date} onChange={(e) => setDate(e.target.value)} />
				<SelectField label="Desde" value={from} error={errors.from} onChange={(e) => setFrom(e.target.value)}>
					<option value="">Todo el día</option>
					{HALF_HOURS.slice(0, -1).map((time) => (
						<option key={time}>{time}</option>
					))}
				</SelectField>
				<SelectField label="Hasta" value={to} error={errors.to} onChange={(e) => setTo(e.target.value)}>
					<option value="">Fin del día</option>
					{HALF_HOURS.slice(1).map((time) => (
						<option key={time}>{time}</option>
					))}
				</SelectField>
				<TextField
					label="Motivo del cierre"
					required
					className="sm:col-span-2"
					maxLength={200}
					hint="Si hay citas afectadas, los estudiantes verán este motivo."
					value={reason}
					error={errors.reason}
					onChange={(e) => setReason(e.target.value)}
				/>
				{create.error && (
					<p role="alert" className="rounded-lg bg-chip-alerta px-4 py-3 text-sm font-medium text-guinda-800 sm:col-span-2">
						{create.error.message}
					</p>
				)}
			</form>
		</Dialog>
	);
}
