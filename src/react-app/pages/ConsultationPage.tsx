/** Consulta registrada, vista por el médico: recetas complementarias y anulación (CU-17). */
import type { Consultation, Prescription, PrescriptionItemDraft } from "@shared/clinical";
import { formatDateTime } from "@shared/datetime";
import { annulmentSchema, complementaryPrescriptionSchema } from "@shared/schemas/clinical";
import { fieldErrors } from "@shared/schemas/common";
import { ArrowLeft } from "lucide-react";
import { useState } from "react";
import { Link, useParams } from "react-router";
import { useAnnulPrescription, useConsultation, useIssuePrescription } from "../api/clinical";
import { useClinicalCatalogs } from "../api/consultations";
import { AddendumForm } from "../components/AddendumForm";
import { Button } from "../components/Button";
import { ConsultationDetail } from "../components/ConsultationDetail";
import { Dialog } from "../components/Dialog";
import { PrescriptionItemsEditor } from "../components/PrescriptionItemsEditor";
import { StatusChip } from "../components/StatusChip";
import { TextAreaField } from "../components/TextAreaField";
import { useToast } from "../components/Toast";

const alert = "rounded-lg bg-chip-alerta px-3 py-2 text-sm text-guinda-800";

function AnnulDialog({ consultationId, prescription, onClose }: { consultationId: string; prescription: Prescription; onClose: () => void }) {
	const [reason, setReason] = useState("");
	const [error, setError] = useState<string>();
	const annul = useAnnulPrescription(consultationId);
	const toast = useToast();

	function submit() {
		const parsed = annulmentSchema.safeParse({ reason });
		if (!parsed.success) {
			setError(fieldErrors(parsed.error).reason);
			return;
		}
		setError(undefined);
		annul.mutate(
			{ id: prescription.id, reason: parsed.data.reason },
			{
				onSuccess: () => {
					toast.show("Receta anulada.");
					onClose();
				},
			},
		);
	}

	return (
		<Dialog
			open
			title="Anular receta"
			description={`${prescription.code}. No se borra: quedará marcada como no válida.`}
			onClose={onClose}
			footer={
				<>
					<Button variant="secondary" onClick={onClose}>
						Volver
					</Button>
					<Button variant="danger" loading={annul.isPending} onClick={submit}>
						Anular receta
					</Button>
				</>
			}
		>
			<TextAreaField
				label="Motivo de la anulación"
				required
				data-autofocus
				maxLength={200}
				value={reason}
				error={error}
				onChange={(event) => setReason(event.target.value)}
			/>
			{annul.isError && (
				<p role="alert" className={`mt-3 ${alert}`}>
					{annul.error.message}
				</p>
			)}
		</Dialog>
	);
}

function ComplementaryDialog({ consultation, onClose }: { consultation: Consultation; onClose: () => void }) {
	// Reintentar con el mismo identificador no emite dos recetas.
	const [requestId] = useState(() => crypto.randomUUID());
	const [items, setItems] = useState<PrescriptionItemDraft[]>([{}]);
	const [errors, setErrors] = useState<Record<string, string>>({});
	const catalogs = useClinicalCatalogs();
	const issue = useIssuePrescription(consultation.id);
	const toast = useToast();
	const active = new Set(
		consultation.prescriptions.filter((item) => !item.annulment).flatMap((item) => item.items.map((entry) => entry.medicationId)),
	);

	function submit() {
		const parsed = complementaryPrescriptionSchema.safeParse({ requestId, items });
		if (!parsed.success) {
			setErrors(fieldErrors(parsed.error));
			return;
		}
		setErrors({});
		issue.mutate(parsed.data, {
			onSuccess: () => {
				toast.show("Receta complementaria emitida.");
				onClose();
			},
		});
	}

	return (
		<Dialog
			open
			size="lg"
			title="Receta complementaria"
			description="La consulta no cambia; se agrega una adenda."
			onClose={onClose}
			footer={
				<>
					<Button variant="secondary" onClick={onClose}>
						Volver
					</Button>
					<Button loading={issue.isPending} onClick={submit}>
						Emitir receta
					</Button>
				</>
			}
		>
			<div className="space-y-3">
				{catalogs.data && (
					<PrescriptionItemsEditor
						medications={catalogs.data.medications}
						items={items}
						errors={errors}
						onChange={setItems}
						alreadyPrescribed={active}
					/>
				)}
				{errors.items && <p className={alert}>{errors.items}</p>}
				{(issue.error ?? catalogs.error) && (
					<p role="alert" className={alert}>
						{(issue.error ?? catalogs.error)!.message}
					</p>
				)}
			</div>
		</Dialog>
	);
}

export function ConsultationPage() {
	const { id = "" } = useParams();
	const consultation = useConsultation(id);
	const [annulling, setAnnulling] = useState<Prescription | null>(null);
	const [issuing, setIssuing] = useState(false);
	const data = consultation.data;

	return (
		<div className="mx-auto max-w-4xl space-y-4">
			<Link to="/agenda" className="inline-flex items-center gap-2 font-semibold text-guinda-700 underline">
				<ArrowLeft className="size-4" aria-hidden="true" />
				Volver a la agenda
			</Link>
			{consultation.isError && (
				<p role="alert" className={alert}>
					{consultation.error.message}
				</p>
			)}
			{consultation.isPending && (
				<p role="status" className="text-sm text-texto-secundario">
					Cargando la consulta…
				</p>
			)}
			{data && (
				<article className="space-y-4 rounded-card bg-superficie p-5 shadow-card">
					<header className="flex flex-wrap items-center justify-between gap-3">
						<div>
							<h1 className="font-serif text-2xl font-bold text-texto">Consulta {data.appointmentCode}</h1>
							<p className="text-sm text-texto-secundario">
								{data.specialty} · Dr(a). {data.doctor.fullName} · {formatDateTime(data.startsAt)}
							</p>
						</div>
						<div className="flex flex-wrap items-center gap-2">
							{data.lateRecord && <StatusChip label="Registro tardío" tone="warning" />}
							{data.actions.canAddPrescription && (
								<Button variant="secondary" onClick={() => setIssuing(true)}>
									Emitir receta complementaria
								</Button>
							)}
						</div>
					</header>
					<ConsultationDetail consultation={data} onAnnul={setAnnulling} />
					{data.actions.canAddAddendum && <AddendumForm consultationId={data.id} />}
				</article>
			)}
			{annulling && <AnnulDialog consultationId={id} prescription={annulling} onClose={() => setAnnulling(null)} />}
			{issuing && data && <ComplementaryDialog consultation={data} onClose={() => setIssuing(false)} />}
		</div>
	);
}
