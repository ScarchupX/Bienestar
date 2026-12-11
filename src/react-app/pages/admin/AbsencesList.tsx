/** Inasistencias que aún pueden sancionar: confirmar o justificar (FR-001a). */
import { formatDateTime } from "@shared/datetime";
import type { AdminAbsence } from "@shared/penalties";
import { useState } from "react";
import { useAbsences, useConfirmAbsence, useJustifyAbsence } from "../../api/penalties";
import { Button } from "../../components/Button";
import { EmptyState } from "../../components/EmptyState";
import { Pagination } from "../../components/Pagination";
import { StatusChip } from "../../components/StatusChip";
import { useToast } from "../../components/Toast";
import { ResolutionDialog } from "./ResolutionDialog";

export function AbsencesList() {
	const [page, setPage] = useState(1);
	const [justifying, setJustifying] = useState<AdminAbsence | null>(null);
	const absences = useAbsences(page);
	const confirm = useConfirmAbsence();
	const justify = useJustifyAbsence();
	const toast = useToast();

	function close() {
		justify.reset();
		setJustifying(null);
	}

	return (
		<div>
			<h2 className="font-serif text-xl font-bold text-texto">Inasistencias por resolver</h2>
			<p className="mt-1 text-sm text-texto-secundario">
				Las marcadas por el sistema no cuentan hasta que las confirmes. Una falta justificada nunca sanciona.
			</p>
			{(absences.error ?? confirm.error) && (
				<p role="alert" className="mt-3 text-rojo-600">
					{(absences.error ?? confirm.error)!.message}
				</p>
			)}
			{absences.isPending && (
				<p role="status" className="py-6 text-center text-texto-secundario">
					Cargando inasistencias…
				</p>
			)}
			{absences.data?.items.length === 0 && <EmptyState title="No hay inasistencias por resolver" />}
			<ul className="mt-3 space-y-3">
				{absences.data?.items.map((item) => (
					<li key={item.appointmentId} className="flex flex-wrap items-center justify-between gap-3 rounded-lg bg-superficie-sutil p-4">
						<div className="min-w-0">
							<p className="flex flex-wrap items-center gap-2">
								<span className="font-semibold text-texto">{item.student.fullName}</span>
								<span className="text-sm text-texto-secundario">{item.student.studentCode}</span>
								<StatusChip
									label={item.state === "pending" ? "Por confirmar" : "Computable"}
									tone={item.state === "pending" ? "warning" : "neutral"}
								/>
							</p>
							<p className="text-sm text-texto-secundario">
								{item.code} · {item.specialty} · {item.doctor} · {formatDateTime(item.startsAt)}
							</p>
						</div>
						<div className="flex gap-2">
							{item.state === "pending" && (
								<Button
									className="px-3 py-1.5 text-sm"
									loading={confirm.isPending && confirm.variables === item.appointmentId}
									onClick={() =>
										confirm.mutate(item.appointmentId, {
											onSuccess: ({ penaltyCreated }) =>
												toast.show(penaltyCreated ? "Falta confirmada. Se creó una penalidad." : "Falta confirmada."),
										})
									}
								>
									Confirmar
								</Button>
							)}
							<Button variant="secondary" className="px-3 py-1.5 text-sm" onClick={() => setJustifying(item)}>
								Justificar
							</Button>
						</div>
					</li>
				))}
			</ul>
			{absences.data && absences.data.meta.total > 0 && (
				<Pagination {...absences.data.meta} onPageChange={setPage} noun="inasistencias" />
			)}
			{justifying && (
				<ResolutionDialog
					title={`Justificar la falta de ${justifying.student.fullName}`}
					description="La cita sigue como Inasistencia, pero nunca contará para una penalidad."
					confirmLabel="Justificar falta"
					loading={justify.isPending}
					serverError={justify.error?.message}
					onClose={close}
					onConfirm={(reason) =>
						justify.mutate(
							{ id: justifying.appointmentId, reason },
							{
								onSuccess: () => {
									toast.show("La falta quedó justificada.");
									close();
								},
							},
						)
					}
				/>
			)}
		</div>
	);
}
