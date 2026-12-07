/** Historial de eventos de seguridad de un usuario, en panel lateral (FR-034a). */
import { formatDateTime } from "@shared/datetime";
import { History } from "lucide-react";
import { useState } from "react";
import { useSecurityEvents, type UserRow } from "../../api/admin";
import { Dialog } from "../../components/Dialog";
import { EmptyState } from "../../components/EmptyState";
import { Pagination } from "../../components/Pagination";

export function SecurityEventsPanel({ user, onClose }: { user: UserRow | null; onClose: () => void }) {
	const [page, setPage] = useState(1);
	const events = useSecurityEvents(user?.id ?? null, page);

	function close() {
		setPage(1);
		onClose();
	}

	return (
		<Dialog
			open={user !== null}
			variant="side"
			title={user ? `Historial de ${user.fullName}` : ""}
			description="Eventos de seguridad del más reciente al más antiguo. Hora de Lima."
			onClose={close}
		>
			{events.isPending ? (
				<p role="status" className="text-texto-secundario">
					Cargando eventos…
				</p>
			) : events.isError ? (
				<p role="alert" className="text-rojo-600">
					{events.error.message}
				</p>
			) : events.data.items.length === 0 ? (
				<EmptyState icon={<History className="size-8" />} title="Sin eventos registrados" />
			) : (
				<>
					<ol className="space-y-3" aria-busy={events.isFetching || undefined}>
						{events.data.items.map((event) => (
							<li key={event.id} className="rounded-lg bg-superficie-sutil p-3">
								<div className="flex flex-wrap items-baseline justify-between gap-2">
									<p className="font-semibold text-texto">{event.typeLabel}</p>
									<time dateTime={new Date(event.occurredAt).toISOString()} className="text-xs text-texto-secundario">
										{formatDateTime(event.occurredAt)}
									</time>
								</div>
								<p className="text-sm text-texto-secundario">
									Autor: {event.actor ? event.actor.fullName : "El propio usuario o el sistema"}
								</p>
								{event.detail && <p className="mt-1 text-sm text-texto">{event.detail}</p>}
							</li>
						))}
					</ol>
					<Pagination {...events.data.meta} onPageChange={setPage} noun="eventos" />
				</>
			)}
		</Dialog>
	);
}
