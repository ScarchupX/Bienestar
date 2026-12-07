import { CircleAlert, CircleCheck, X } from "lucide-react";
import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from "react";
import { cn } from "../lib/cn";

type ToastTone = "success" | "error";
interface ToastMessage {
	id: number;
	tone: ToastTone;
	text: string;
}

interface ToastApi {
	show: (text: string, tone?: ToastTone) => void;
}

const ToastContext = createContext<ToastApi | null>(null);

/** Avisos breves anunciados a lectores de pantalla (`role="status"`, CHK031). */
export function ToastProvider({ children }: { children: ReactNode }) {
	const [messages, setMessages] = useState<ToastMessage[]>([]);

	const dismiss = useCallback((id: number) => {
		setMessages((current) => current.filter((message) => message.id !== id));
	}, []);

	const show = useCallback(
		(text: string, tone: ToastTone = "success") => {
			const id = Date.now() + Math.random();
			setMessages((current) => [...current, { id, tone, text }]);
			window.setTimeout(() => dismiss(id), 6000);
		},
		[dismiss],
	);

	const api = useMemo(() => ({ show }), [show]);

	return (
		<ToastContext.Provider value={api}>
			{children}
			<div role="status" aria-live="polite" className="fixed right-4 bottom-4 z-[60] flex w-[min(24rem,calc(100vw-2rem))] flex-col gap-2">
				{messages.map((message) => (
					<div
						key={message.id}
						className={cn(
							"flex items-start gap-3 rounded-card px-4 py-3 text-sm shadow-card ring-1",
							message.tone === "success" ? "bg-exito-fondo text-texto ring-exito-texto/30" : "bg-chip-alerta text-texto ring-rojo-600/30",
						)}
					>
						{message.tone === "success" ? (
							<CircleCheck className="size-5 shrink-0 text-exito-texto" aria-hidden="true" />
						) : (
							<CircleAlert className="size-5 shrink-0 text-rojo-600" aria-hidden="true" />
						)}
						<p className="flex-1">{message.text}</p>
						<button type="button" aria-label="Cerrar aviso" onClick={() => dismiss(message.id)}>
							<X className="size-4" aria-hidden="true" />
						</button>
					</div>
				))}
			</div>
		</ToastContext.Provider>
	);
}

// eslint-disable-next-line react-refresh/only-export-components -- el hook vive junto a su proveedor
export function useToast(): ToastApi {
	const api = useContext(ToastContext);
	if (!api) throw new Error("useToast debe usarse dentro de ToastProvider");
	return api;
}
