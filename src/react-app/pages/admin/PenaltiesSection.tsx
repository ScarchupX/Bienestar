/** "Control de Penalidades": resumen, listado y revocación (CU-10; FR-006, FR-007). */
import { formatDate, formatDateTime } from "@shared/datetime";
import { PENALTY_STATUSES, PENALTY_STATUS_LABELS, type AdminPenalty, type PenaltyStatus } from "@shared/penalties";
import { Ban, CheckCircle2, ListChecks, Gavel, Undo2 } from "lucide-react";
import { useState } from "react";
import { usePenalties, useRevokePenalty } from "../../api/penalties";
import { Button } from "../../components/Button";
import { EmptyState } from "../../components/EmptyState";
import { KpiCard } from "../../components/KpiCard";
import { Pagination } from "../../components/Pagination";
import { SelectField } from "../../components/SelectField";
import { StatusChip } from "../../components/StatusChip";
import { useToast } from "../../components/Toast";
import { AbsencesList } from "./AbsencesList";
import { ResolutionDialog } from "./ResolutionDialog";

const CARDS = [
	{ key: "total", label: "Total", icon: ListChecks },
	{ key: "active", label: "Activas", icon: Ban },
	{ key: "completed", label: "Cumplidas", icon: CheckCircle2 },
	{ key: "revoked", label: "Revocadas", icon: Undo2 },
] as const;

const TONES = { active: "danger", completed: "success", revoked: "neutral" } as const;

function PenaltyItem({ penalty, onRevoke }: { penalty: AdminPenalty; onRevoke: () => void }) {
	return (
		<li className="rounded-lg bg-superficie-sutil p-4">
			<div className="flex flex-wrap items-center justify-between gap-3">
				<p className="flex flex-wrap items-center gap-2">
					<span className="font-semibold text-texto">{penalty.student.fullName}</span>
					<span className="text-sm text-texto-secundario">{penalty.student.studentCode}</span>
					<StatusChip label={PENALTY_STATUS_LABELS[penalty.status]} tone={TONES[penalty.status]} dot />
				</p>
				{penalty.status === "active" && (
					<Button variant="secondary" className="px-3 py-1.5 text-sm" onClick={onRevoke}>
						Revocar penalidad
					</Button>
				)}
			</div>
			<p className="mt-2 text-sm text-texto">
				{penalty.reason} · {penalty.days} días · {formatDate(penalty.startsAt)} al {formatDate(penalty.endsAt - 1)}
			</p>
			{penalty.appointments.length > 0 && (
				<ul className="mt-1 text-sm text-texto-secundario">
					{penalty.appointments.map((appointment) => (
						<li key={appointment.code}>
							{appointment.code} · {appointment.specialty} · {formatDateTime(appointment.startsAt)}
						</li>
					))}
				</ul>
			)}
			{penalty.revocation && (
				<p className="mt-2 text-sm text-texto-secundario">
					Revocada el {formatDate(penalty.revocation.at)} por {penalty.revocation.by}: {penalty.revocation.reason}
				</p>
			)}
		</li>
	);
}

export function PenaltiesSection() {
	const [status, setStatus] = useState<PenaltyStatus | "">("");
	const [page, setPage] = useState(1);
	const [revoking, setRevoking] = useState<AdminPenalty | null>(null);
	const penalties = usePenalties(status, page);
	const revoke = useRevokePenalty();
	const toast = useToast();

	function close() {
		revoke.reset();
		setRevoking(null);
	}

	return (
		<section
			id="penalidades"
			aria-labelledby="penalidades-titulo"
			className="scroll-mt-24 space-y-5 rounded-card bg-superficie p-5 shadow-card sm:p-6"
		>
			<div className="flex gap-3">
				<Gavel className="mt-1 size-6 shrink-0 text-guinda-700" aria-hidden="true" />
				<div>
					<h1 id="penalidades-titulo" className="font-serif text-2xl font-bold text-texto">
						Control de Penalidades
					</h1>
					<p className="mt-1 text-sm text-texto-secundario">
						Dos inasistencias injustificadas en un ciclo suspenden las reservas por 30 días.
					</p>
				</div>
			</div>
			{penalties.data && (
				<div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
					{CARDS.map((card) => (
						<KpiCard key={card.key} label={card.label} value={penalties.data.counts[card.key]} icon={card.icon} />
					))}
				</div>
			)}
			<SelectField
				label="Estado"
				className="max-w-xs"
				value={status}
				onChange={(event) => {
					setStatus(event.target.value as PenaltyStatus | "");
					setPage(1);
				}}
			>
				<option value="">Todas</option>
				{PENALTY_STATUSES.map((value) => (
					<option key={value} value={value}>
						{PENALTY_STATUS_LABELS[value]}
					</option>
				))}
			</SelectField>
			{penalties.isError && (
				<p role="alert" className="text-rojo-600">
					{penalties.error.message}
				</p>
			)}
			{penalties.isPending && (
				<p role="status" className="py-6 text-center text-texto-secundario">
					Cargando penalidades…
				</p>
			)}
			{penalties.data?.items.length === 0 && <EmptyState title="No hay penalidades con este filtro" />}
			<ul className="space-y-3">
				{penalties.data?.items.map((penalty) => (
					<PenaltyItem key={penalty.id} penalty={penalty} onRevoke={() => setRevoking(penalty)} />
				))}
			</ul>
			{penalties.data && penalties.data.meta.total > 0 && (
				<Pagination {...penalties.data.meta} onPageChange={setPage} noun="penalidades" />
			)}
			<AbsencesList />
			{revoking && (
				<ResolutionDialog
					title={`Revocar la penalidad de ${revoking.student.fullName}`}
					description="El estudiante podrá reservar de nuevo y sus dos faltas quedarán perdonadas. No se puede deshacer."
					confirmLabel="Confirmar revocación"
					loading={revoke.isPending}
					serverError={revoke.error?.message}
					onClose={close}
					onConfirm={(reason) =>
						revoke.mutate(
							{ id: revoking.id, reason },
							{
								onSuccess: () => {
									toast.show("La penalidad quedó revocada.");
									close();
								},
							},
						)
					}
				/>
			)}
		</section>
	);
}
