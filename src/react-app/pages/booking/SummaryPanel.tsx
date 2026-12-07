/** Resumen de la cita, motivo opcional y aceptación del reglamento (FR-015, FR-016). */
import { REGULATION, type AvailabilityBlock, type DoctorCardData } from "@shared/appointments";
import { formatLongDate, formatTime } from "@shared/datetime";
import { useId } from "react";
import { useProfile } from "../../api/profile";
import { Button } from "../../components/Button";
import { TextAreaField } from "../../components/TextAreaField";

function Row({ term, value }: { term: string; value: string }) {
	return (
		<div className="flex justify-between gap-3">
			<dt className="text-texto-secundario">{term}</dt>
			<dd className="text-right font-semibold text-texto">{value}</dd>
		</div>
	);
}

export function SummaryPanel({
	specialty,
	doctor,
	block,
	reason,
	onReasonChange,
	accepted,
	onAcceptedChange,
	onConfirm,
	onClear,
	submitting,
	blocked,
}: {
	specialty: string | undefined;
	doctor: DoctorCardData | undefined;
	block: AvailabilityBlock | undefined;
	reason: string;
	onReasonChange: (value: string) => void;
	accepted: boolean;
	onAcceptedChange: (value: boolean) => void;
	onConfirm: () => void;
	onClear: () => void;
	submitting: boolean;
	blocked: boolean;
}) {
	const profile = useProfile();
	const titleId = useId();
	const acceptId = useId();
	return (
		<section aria-labelledby={titleId} className="space-y-4 rounded-card bg-superficie p-5 shadow-card">
			<h2 id={titleId} className="font-serif text-lg font-bold text-texto">
				Resumen de Cita Médica
			</h2>
			<dl className="space-y-1.5 text-sm">
				{profile.data && (
					<Row term="Estudiante" value={`${profile.data.firstNames} ${profile.data.lastNames} (${profile.data.studentCode ?? "—"})`} />
				)}
				<Row term="Especialidad" value={specialty ?? "—"} />
				<Row term="Profesional" value={doctor ? `Dr(a). ${doctor.fullName}` : "—"} />
				<Row term="Fecha" value={block ? formatLongDate(block.startsAt) : "—"} />
				<Row term="Horario" value={block ? `${formatTime(block.startsAt)} - ${formatTime(block.endsAt)}` : "Elige un horario"} />
				<Row term="Consultorio" value={block?.room ?? "—"} />
			</dl>
			{block?.lateNotice && (
				<p className="rounded-lg bg-advertencia-fondo px-3 py-2 text-sm text-advertencia-texto">
					Faltan menos de 24 horas para este turno: cancelarlo o reprogramarlo se registrará como cambio tardío.
				</p>
			)}
			<TextAreaField
				label="Motivo de consulta (opcional)"
				value={reason}
				maxLength={300}
				hint={`${reason.length}/300 caracteres`}
				onChange={(event) => onReasonChange(event.target.value)}
			/>
			<div className="text-sm">
				<div className="flex items-start gap-2">
					<input
						id={acceptId}
						type="checkbox"
						checked={accepted}
						onChange={(event) => onAcceptedChange(event.target.checked)}
						className="mt-0.5 size-4 accent-guinda-700"
					/>
					<label htmlFor={acceptId} className="font-semibold text-texto">
						Acepto el reglamento de atención de Bienestar Universitario.
					</label>
				</div>
				<details className="mt-1 ml-6 text-texto-secundario">
					<summary className="cursor-pointer font-medium text-guinda-700">Leer el reglamento</summary>
					<ul className="mt-1 list-disc space-y-1 pl-4">
						{REGULATION.map((item) => (
							<li key={item.title}>{item.text}</li>
						))}
					</ul>
				</details>
			</div>
			<div className="space-y-2">
				<Button className="w-full" onClick={onConfirm} loading={submitting} disabled={!block || !accepted || blocked}>
					Confirmar Cita Médica
				</Button>
				<Button className="w-full" variant="secondary" onClick={onClear}>
					Limpiar Selección
				</Button>
			</div>
		</section>
	);
}
