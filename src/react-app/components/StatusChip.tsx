import { cn } from "../lib/cn";

type Tone = "success" | "danger" | "neutral" | "warning" | "brand";

const TONES: Record<Tone, string> = {
	success: "bg-exito-fondo text-exito-texto",
	danger: "bg-chip-alerta text-guinda-800",
	neutral: "bg-superficie-sutil text-texto ring-1 ring-texto/15",
	warning: "bg-advertencia-fondo text-advertencia-texto",
	brand: "bg-chip-rosa text-guinda-700",
};

/** Etiqueta de estado: siempre con texto, nunca solo color (CHK033, WCAG 1.4.1). */
export function StatusChip({ label, tone, dot = false }: { label: string; tone: Tone; dot?: boolean }) {
	return (
		<span
			className={cn(
				"inline-flex items-center gap-1.5 rounded-md px-2 py-0.5 text-xs font-semibold",
				TONES[tone],
			)}
		>
			{dot && <span className="size-1.5 rounded-full bg-current" aria-hidden="true" />}
			{label}
		</span>
	);
}
