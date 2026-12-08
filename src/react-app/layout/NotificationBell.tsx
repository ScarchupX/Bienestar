import { formatDateTime } from "@shared/datetime";
import { Bell } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import { useMarkRead, useNotifications } from "../api/notifications";
import { Pagination } from "../components/Pagination";
import { StatusChip } from "../components/StatusChip";
import { cn } from "../lib/cn";

const LINK = "text-xs font-semibold text-guinda-700 hover:underline";

/** Campana con las notificaciones propias (CU-11; FR-012). El contador no se muestra cuando es 0. */
export function NotificationBell() {
	const [open, setOpen] = useState(false);
	const [page, setPage] = useState(1);
	const panelId = useId();
	const wrapperRef = useRef<HTMLDivElement>(null);
	const buttonRef = useRef<HTMLButtonElement>(null);
	const notifications = useNotifications(page);
	const markRead = useMarkRead();
	const unread = notifications.data?.unread ?? 0;

	useEffect(() => {
		if (!open) return;
		function onPointer(event: MouseEvent) {
			if (!wrapperRef.current?.contains(event.target as Node)) setOpen(false);
		}
		function onKey(event: KeyboardEvent) {
			if (event.key !== "Escape") return;
			setOpen(false);
			buttonRef.current?.focus();
		}
		document.addEventListener("mousedown", onPointer);
		document.addEventListener("keydown", onKey);
		return () => {
			document.removeEventListener("mousedown", onPointer);
			document.removeEventListener("keydown", onKey);
		};
	}, [open]);

	const label = unread > 0 ? `Notificaciones, ${unread} sin leer` : "Notificaciones";

	return (
		<div ref={wrapperRef} className="relative">
			<button
				ref={buttonRef}
				type="button"
				aria-label={label}
				aria-expanded={open}
				aria-controls={panelId}
				onClick={() => setOpen((value) => !value)}
				className="relative rounded-full p-2 text-guinda-700 hover:bg-superficie-sutil"
			>
				<Bell className="size-6" aria-hidden="true" />
				{unread > 0 && (
					<span aria-hidden="true" className="absolute -top-0.5 -right-0.5 grid h-5 min-w-5 place-items-center rounded-full bg-rojo-500 px-1 text-xs font-bold text-blanco">
						{unread > 99 ? "99+" : unread}
					</span>
				)}
			</button>
			{open && (
				<div
					id={panelId}
					role="region"
					aria-label="Notificaciones"
					className="absolute right-0 z-20 mt-2 max-h-[70vh] w-[22rem] overflow-y-auto max-sm:fixed max-sm:inset-x-4 max-sm:top-16 max-sm:w-auto rounded-card bg-superficie p-4 text-sm shadow-card ring-1 ring-texto/10"
				>
					{notifications.isError ? (
						<p role="alert" className="text-rojo-600">
							{notifications.error.message}
						</p>
					) : !notifications.data ? (
						<p role="status" className="text-texto-secundario">
							Cargando notificaciones…
						</p>
					) : notifications.data.items.length === 0 ? (
						<p className="text-texto-secundario">No tienes notificaciones</p>
					) : (
						<>
							{unread > 0 && (
								<button type="button" className={cn(LINK, "mb-2")} onClick={() => markRead.mutate(null)}>
									Marcar todas como leídas
								</button>
							)}
							<ul className="divide-y divide-texto/10">
								{notifications.data.items.map((item) => (
									<li key={item.id} className="py-3">
										<p className="flex flex-wrap items-center gap-2">
											<span className={cn("text-texto", item.readAt === null && "font-bold")}>{item.title}</span>
											{item.readAt === null && <StatusChip label="No leída" tone="brand" />}
										</p>
										<p className="mt-1 break-words text-texto-secundario">{item.message}</p>
										<p className="mt-1 flex flex-wrap items-center justify-between gap-2 text-xs text-texto-secundario">
											{formatDateTime(item.createdAt)}
											{item.readAt === null && (
												<button type="button" className={LINK} onClick={() => markRead.mutate(item.id)}>
													Marcar como leída
												</button>
											)}
										</p>
									</li>
								))}
							</ul>
							{notifications.data.meta.totalPages > 1 && (
								<Pagination {...notifications.data.meta} onPageChange={setPage} noun="avisos" />
							)}
						</>
					)}
				</div>
			)}
		</div>
	);
}
