import { Bell } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";

/**
 * Campana de notificaciones. Hasta la feature 004 no hay notificaciones: muestra el estado vacío
 * sin consultar la API (FR-014, research R19). El contador de no leídas no se muestra cuando es 0.
 */
export function NotificationBell({ unread = 0 }: { unread?: number }) {
	const [open, setOpen] = useState(false);
	const panelId = useId();
	const wrapperRef = useRef<HTMLDivElement>(null);

	useEffect(() => {
		if (!open) return;
		function onPointer(event: MouseEvent) {
			if (!wrapperRef.current?.contains(event.target as Node)) setOpen(false);
		}
		function onKey(event: KeyboardEvent) {
			if (event.key === "Escape") setOpen(false);
		}
		document.addEventListener("mousedown", onPointer);
		document.addEventListener("keydown", onKey);
		return () => {
			document.removeEventListener("mousedown", onPointer);
			document.removeEventListener("keydown", onKey);
		};
	}, [open]);

	const label = unread > 0 ? `Notificaciones (${unread} sin leer)` : "Notificaciones";

	return (
		<div ref={wrapperRef} className="relative">
			<button
				type="button"
				aria-label={label}
				aria-expanded={open}
				aria-controls={panelId}
				onClick={() => setOpen((value) => !value)}
				className="relative rounded-full p-2 text-guinda-700 hover:bg-superficie-sutil"
			>
				<Bell className="size-6" aria-hidden="true" />
				{unread > 0 && (
					<span className="absolute -top-0.5 -right-0.5 grid size-5 place-items-center rounded-full bg-rojo-500 text-xs font-bold text-blanco">
						{unread}
					</span>
				)}
			</button>
			{open && (
				<div
					id={panelId}
					role="region"
					aria-label="Notificaciones"
					className="absolute right-0 z-20 mt-2 w-72 rounded-card bg-superficie p-4 text-sm shadow-card ring-1 ring-texto/10"
				>
					<p className="text-texto-secundario">No tienes notificaciones</p>
				</div>
			)}
		</div>
	);
}
