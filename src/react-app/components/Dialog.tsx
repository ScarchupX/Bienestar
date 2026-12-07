import { X } from "lucide-react";
import { useEffect, useId, useRef, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { cn } from "../lib/cn";

const FOCUSABLE =
	'a[href], button:not([disabled]), textarea:not([disabled]), input:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])';

export interface DialogProps {
	open: boolean;
	title: string;
	description?: ReactNode;
	onClose: () => void;
	children: ReactNode;
	footer?: ReactNode;
	/** "side" = panel lateral (historial de eventos). */
	variant?: "center" | "side";
	size?: "md" | "lg";
}

/**
 * Diálogo modal accesible: foco atrapado dentro, `Esc` cierra y el foco vuelve al control que lo
 * abrió (CHK030); `role="dialog"` con `aria-modal` y `aria-labelledby`.
 */
export function Dialog({ open, title, description, onClose, children, footer, variant = "center", size = "md" }: DialogProps) {
	const titleId = useId();
	const descriptionId = useId();
	const panelRef = useRef<HTMLDivElement>(null);
	const onCloseRef = useRef(onClose);
	useEffect(() => {
		onCloseRef.current = onClose;
	}, [onClose]);

	useEffect(() => {
		if (!open) return;
		const previouslyFocused = document.activeElement as HTMLElement | null;
		const panel = panelRef.current;
		const first = panel?.querySelector<HTMLElement>("[data-autofocus]") ?? panel?.querySelector<HTMLElement>(FOCUSABLE);
		(first ?? panel)?.focus();

		function onKeyDown(event: KeyboardEvent) {
			if (event.key === "Escape") {
				event.stopPropagation();
				onCloseRef.current();
				return;
			}
			if (event.key !== "Tab" || !panel) return;
			const focusables = Array.from(panel.querySelectorAll<HTMLElement>(FOCUSABLE));
			if (focusables.length === 0) {
				event.preventDefault();
				return;
			}
			const firstEl = focusables[0]!;
			const lastEl = focusables[focusables.length - 1]!;
			if (event.shiftKey && document.activeElement === firstEl) {
				event.preventDefault();
				lastEl.focus();
			} else if (!event.shiftKey && document.activeElement === lastEl) {
				event.preventDefault();
				firstEl.focus();
			}
		}

		document.addEventListener("keydown", onKeyDown);
		const { overflow } = document.body.style;
		document.body.style.overflow = "hidden";
		return () => {
			document.removeEventListener("keydown", onKeyDown);
			document.body.style.overflow = overflow;
			previouslyFocused?.focus();
		};
	}, [open]);

	if (!open) return null;

	return createPortal(
		<div className="fixed inset-0 z-50 flex items-center justify-center p-4">
			<div className="absolute inset-0 bg-texto/50" aria-hidden="true" onClick={onClose} />
			<div
				ref={panelRef}
				role="dialog"
				aria-modal="true"
				aria-labelledby={titleId}
				aria-describedby={description ? descriptionId : undefined}
				tabIndex={-1}
				className={cn(
					"relative flex max-h-[90vh] w-full flex-col overflow-hidden bg-superficie shadow-card",
					variant === "side"
						? "ml-auto h-full max-h-none max-w-lg rounded-l-card sm:-mr-4"
						: cn("rounded-card", size === "lg" ? "max-w-2xl" : "max-w-lg"),
				)}
			>
				<div className="flex items-start justify-between gap-4 border-b border-texto/10 px-6 py-4">
					<div>
						<h2 id={titleId} className="text-xl text-texto">
							{title}
						</h2>
						{description && (
							<div id={descriptionId} className="mt-1 text-sm text-texto-secundario">
								{description}
							</div>
						)}
					</div>
					<button
						type="button"
						onClick={onClose}
						aria-label="Cerrar"
						className="rounded-md p-1 text-texto-secundario hover:bg-superficie-sutil"
					>
						<X className="size-5" aria-hidden="true" />
					</button>
				</div>
				<div className="flex-1 overflow-y-auto px-6 py-4">{children}</div>
				{footer && (
					<div className="flex flex-wrap justify-end gap-2 border-t border-texto/10 px-6 py-4">{footer}</div>
				)}
			</div>
		</div>,
		document.body,
	);
}
