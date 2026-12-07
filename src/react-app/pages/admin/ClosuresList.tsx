/** Cierres vigentes y futuros, con reapertura (FR-007). */
import { DAY_MS, formatDate, formatTime } from "@shared/datetime";
import { useClosures, useReopen } from "../../api/schedules";
import { Button } from "../../components/Button";
import { useToast } from "../../components/Toast";

export function ClosuresList() {
	const closures = useClosures();
	const reopen = useReopen();
	const toast = useToast();
	const items = closures.data?.items ?? [];

	return (
		<div>
			<h3 className="font-serif text-lg font-semibold text-texto">Cierres vigentes</h3>
			{items.length === 0 && <p className="mt-1 text-sm text-texto-secundario">No hay cierres.</p>}
			<ul className="mt-2 space-y-2">
				{items.map((closure) => {
					const label = `${closure.doctorName ?? "Todos los médicos"}, ${formatDate(closure.startsAt)}`;
					return (
						<li key={closure.id} className="flex flex-col gap-2 rounded-lg bg-superficie-sutil p-3 text-sm sm:flex-row sm:items-center sm:justify-between">
							<div className="min-w-0">
								<p className="font-semibold text-texto">{label}</p>
								<p className="text-texto-secundario">
									{closure.endsAt - closure.startsAt >= DAY_MS
										? "Todo el día"
										: `${formatTime(closure.startsAt)} a ${formatTime(closure.endsAt)}`}{" "}
									· {closure.reason}
								</p>
							</div>
							<Button
								variant="secondary"
								className="px-3 py-1.5 text-sm"
								aria-label={`Reabrir el cierre de ${label}`}
								onClick={() =>
									reopen.mutate(
										{ kind: "closures", id: closure.id },
										{ onSuccess: () => toast.show("Cierre reabierto.") },
									)
								}
							>
								Reabrir
							</Button>
						</li>
					);
				})}
			</ul>
			{reopen.error && (
				<p role="alert" className="mt-2 rounded-lg bg-chip-alerta px-4 py-3 text-sm text-guinda-800">
					{reopen.error.message}
				</p>
			)}
		</div>
	);
}
