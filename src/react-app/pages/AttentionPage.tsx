/** Portal Médico: registro de atención y consulta (CU-12; FR-008 a FR-016a; prototipo 06-portal-medico). */
import { TEXT_LIMIT, type AttentionForm, type ClinicalCatalogs, type ConsultationDraft } from "@shared/clinical";
import { formatDateTime, formatTime } from "@shared/datetime";
import { consultationMessage, consultationSchema } from "@shared/schemas/clinical";
import { fieldErrors } from "@shared/schemas/common";
import { ArrowLeft, GraduationCap } from "lucide-react";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { Link, useBlocker, useNavigate, useParams } from "react-router";
import { ApiError } from "../api/client";
import { useAttentionForm, useClinicalCatalogs, useSaveConsultation } from "../api/consultations";
import { useSession } from "../api/session";
import { Button } from "../components/Button";
import { Dialog } from "../components/Dialog";
import { PatientRecordView } from "../components/PatientRecordView";
import { PrescriptionItemsEditor } from "../components/PrescriptionItemsEditor";
import { StatusChip } from "../components/StatusChip";
import { TextAreaField } from "../components/TextAreaField";
import { TextField } from "../components/TextField";
import { useToast } from "../components/Toast";
import { useDraftAutosave, type DraftState } from "../lib/useDraftAutosave";
import { DiagnosisSection } from "./attention/DiagnosisSection";
import { Section } from "./attention/Section";
import { VitalsSection } from "./attention/VitalsSection";

const card = "rounded-card bg-superficie p-5 shadow-card";

function BackLink() {
	return (
		<Link to="/agenda" className="inline-flex items-center gap-2 font-semibold text-guinda-700 underline">
			<ArrowLeft className="size-4" aria-hidden="true" />
			Volver a la agenda
		</Link>
	);
}

export function AttentionPage() {
	const { appointmentId = "" } = useParams();
	const form = useAttentionForm(appointmentId);
	const catalogs = useClinicalCatalogs();
	const error = form.error ?? catalogs.error;

	if (error) {
		return (
			<div className="mx-auto max-w-xl space-y-3">
				<p role="alert" className="rounded-lg bg-chip-alerta px-4 py-3 text-guinda-800">
					{error.message}
				</p>
				<BackLink />
			</div>
		);
	}
	if (!form.data || !catalogs.data) {
		return (
			<p role="status" className="text-center text-texto-secundario">
				Cargando la ficha…
			</p>
		);
	}
	return <AttentionSheet key={appointmentId} form={form.data} catalogs={catalogs.data} />;
}

function draftText({ status, savedAt, message }: DraftState): string {
	if (status === "blocked") return `${message ?? ""} Lo escrito desde entonces no se guardará.`;
	if (status === "offline") return "Sin conexión: lo escrito no está guardado todavía. No cierres la página.";
	if (status === "pending") return "Cambios sin guardar…";
	return savedAt ? `Borrador guardado a las ${formatTime(savedAt)}` : "El borrador se guarda solo mientras escribes.";
}

/** Los diagnósticos sin código no se envían. */
function toInput(content: ConsultationDraft) {
	const { primaryDiagnosis, secondaryDiagnosis, ...rest } = content;
	return {
		...rest,
		primaryDiagnosis: primaryDiagnosis?.code ? primaryDiagnosis : undefined,
		secondaryDiagnosis: secondaryDiagnosis?.code ? secondaryDiagnosis : undefined,
	};
}

function AttentionSheet({ form, catalogs }: { form: AttentionForm; catalogs: ClinicalCatalogs }) {
	const [content, setContent] = useState<ConsultationDraft>(() => form.draft?.content ?? {});
	const [errors, setErrors] = useState<Record<string, string>>({});
	const [failure, setFailure] = useState<string | null>(null);
	const [sending, setSending] = useState(false);
	const [showRecord, setShowRecord] = useState(false);
	const formRef = useRef<HTMLFormElement>(null);
	const { state, saver } = useDraftAutosave(form.appointmentId, content, form.draft);
	const save = useSaveConsultation(form.appointmentId);
	const session = useSession().data?.user;
	const navigate = useNavigate();
	const toast = useToast();
	// Al salir se guarda; solo se advierte cuando no es posible.
	const blocker = useBlocker(() => saver.dirty && (state.status === "offline" || state.status === "blocked"));
	const { student } = form;

	const update = (change: Partial<ConsultationDraft>) => setContent((current) => ({ ...current, ...change }));

	useEffect(() => {
		formRef.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus();
	}, [errors]);

	async function submit(event: FormEvent) {
		event.preventDefault();
		const input = toInput(content);
		const parsed = consultationSchema.safeParse(input);
		if (!parsed.success) {
			const fields = fieldErrors(parsed.error);
			setErrors(fields);
			setFailure(consultationMessage(fields) ?? "Revisa los campos señalados.");
			return;
		}
		setErrors({});
		setFailure(null);
		setSending(true);
		const draftVersion = await saver.pause();
		try {
			const result = await save.mutateAsync({ ...input, draftVersion, editorId: saver.editorId });
			saver.discard();
			toast.show("Consulta registrada.");
			await navigate(`/agenda/consultas/${result.consultationId}`);
		} catch (error) {
			saver.resume();
			setSending(false);
			setErrors(error instanceof ApiError ? error.fields : {});
			setFailure(error instanceof Error ? error.message : "No se pudo guardar la consulta.");
		}
	}

	const text = (key: "symptoms" | "physicalExam" | "instructions" | "observations", label: string, required = false) => (
		<TextAreaField
			label={label}
			required={required}
			maxLength={TEXT_LIMIT}
			value={content[key] ?? ""}
			error={errors[key]}
			onChange={(event) => update({ [key]: event.target.value })}
		/>
	);

	return (
		<form ref={formRef} onSubmit={submit} noValidate className="mx-auto max-w-5xl space-y-5">
			<BackLink />
			<header className={`${card} flex flex-wrap items-center justify-between gap-3`}>
				<div>
					<p className="text-xs font-semibold tracking-wider text-texto-secundario uppercase">
						Dirección de Bienestar Universitario{session?.code && ` • ${session.code}`}
					</p>
					<h1 className="font-serif text-2xl font-bold text-guinda-700">Portal Médico - Registro de Atención y Consulta Médica</h1>
					{session && (
						<p className="text-sm text-texto-secundario">{`Atendiendo como: Dr(a). ${session.firstNames} ${session.lastNames} (${session.subtitle})`}</p>
					)}
				</div>
				<div className="flex flex-wrap items-center gap-2">
					<StatusChip label="En atención presencial" tone="brand" dot />
					{form.lateRecord && <StatusChip label="Registro tardío" tone="warning" />}
					<p className="text-sm font-semibold text-texto">Turno: {formatDateTime(form.startsAt)}</p>
				</div>
			</header>

			<section aria-label="Estudiante" className={`${card} flex flex-wrap items-center gap-4`}>
				<span className="rounded-lg bg-superficie-sutil p-3 text-guinda-700">
					<GraduationCap className="size-6" aria-hidden="true" />
				</span>
				<div className="min-w-0 flex-1">
					<p className="font-serif text-lg font-bold text-texto">{student.fullName}</p>
					<p className="text-sm text-texto-secundario">
						Código {student.studentCode} · {student.school} · {student.recordNumber} · Cita {form.appointmentCode}
					</p>
				</div>
				<Button variant="secondary" onClick={() => setShowRecord(true)}>
					Ver Historial Clínico
				</Button>
			</section>

			<VitalsSection value={content.vitals ?? {}} errors={errors} onChange={(vitals) => update({ vitals })} />

			<div className="grid items-start gap-5 lg:grid-cols-2">
				<Section number={2} title="Motivo de Consulta y Síntomas (Anamnesis)">
					{form.bookingReason && <p className="text-sm text-texto-secundario">Motivo al reservar: {form.bookingReason}</p>}
					{text("symptoms", "Relato cronológico y cuadro clínico", true)}
				</Section>
				<Section number={3} title="Examen Físico Segmentario">
					{text("physicalExam", "Hallazgos clínicos por región")}
				</Section>
			</div>

			<DiagnosisSection
				catalog={catalogs.diagnoses}
				values={content}
				errors={errors}
				onChange={(rank, value) => update({ [rank]: value })}
			/>

			<Section number={5} title="Tratamiento y Generación de Receta Médica">
				{text("instructions", "Indicaciones del tratamiento")}
				<TextField
					label="Duración del tratamiento (días, opcional)"
					type="number"
					inputMode="numeric"
					className="max-w-xs"
					value={content.treatmentDays ?? ""}
					error={errors.treatmentDays}
					onChange={(event) => update({ treatmentDays: event.target.value === "" ? null : Number(event.target.value) })}
				/>
				<PrescriptionItemsEditor
					medications={catalogs.medications}
					items={content.prescriptionItems ?? []}
					errors={errors}
					onChange={(prescriptionItems) => update({ prescriptionItems })}
				/>
			</Section>

			<Section number={6} title="Observaciones, Recomendaciones y Descanso Médico">
				{text("observations", "Indicaciones generales para el paciente", true)}
				<label className="flex items-center gap-2 font-semibold text-texto">
					<input
						type="checkbox"
						className="size-4 accent-guinda-700"
						checked={content.restCertificate ?? false}
						onChange={(event) => update({ restCertificate: event.target.checked })}
					/>
					Descanso médico (24 h)
				</label>
			</Section>

			<div className={`${card} space-y-3`}>
				{failure && (
					<p role="alert" className="rounded-lg bg-chip-alerta px-3 py-2 text-sm text-guinda-800">
						{failure}
					</p>
				)}
				<div className="flex flex-wrap items-center justify-between gap-3">
					<p role="status" className="text-sm text-texto-secundario">
						{draftText(state)}
					</p>
					<div className="flex gap-2">
						{state.status === "blocked" && (
							<Button variant="secondary" onClick={() => window.location.reload()}>
								Recargar la ficha
							</Button>
						)}
						<Button type="submit" loading={sending}>
							Guardar Consulta
						</Button>
					</div>
				</div>
			</div>

			{/* Panel sobre la ficha: no la desmonta ni pierde lo escrito. */}
			<Dialog open={showRecord} variant="side" title="Historial Clínico" onClose={() => setShowRecord(false)}>
				<PatientRecordView studentId={student.id} />
			</Dialog>

			{blocker.state === "blocked" && (
				<Dialog
					open
					title="Hay cambios sin guardar"
					onClose={() => blocker.reset()}
					footer={
						<>
							<Button variant="secondary" onClick={() => blocker.reset()}>
								Seguir aquí
							</Button>
							<Button variant="danger" onClick={() => blocker.proceed()}>
								Salir sin guardar
							</Button>
						</>
					}
				>
					<p className="text-sm text-texto">Si sales ahora, se pierde lo que no llegó a guardarse.</p>
				</Dialog>
			)}
		</form>
	);
}
