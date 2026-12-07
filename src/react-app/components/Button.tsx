import { LoaderCircle } from "lucide-react";
import type { ButtonHTMLAttributes, ReactNode } from "react";
import { cn } from "../lib/cn";

type Variant = "primary" | "secondary" | "ghost" | "danger";

const VARIANTS: Record<Variant, string> = {
	primary: "bg-guinda-700 text-blanco hover:bg-guinda-900",
	secondary: "bg-superficie-sutil text-texto ring-1 ring-texto/15 hover:bg-fondo",
	ghost: "text-guinda-700 hover:bg-superficie-sutil",
	danger: "bg-rojo-600 text-blanco hover:bg-guinda-800",
};

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
	variant?: Variant;
	loading?: boolean;
	icon?: ReactNode;
}

/** Botón con variantes de los tokens; `loading` lo deshabilita y anuncia el estado. */
export function Button({
	variant = "primary",
	loading = false,
	icon,
	className,
	children,
	disabled,
	type = "button",
	...props
}: ButtonProps) {
	return (
		<button
			type={type}
			disabled={disabled || loading}
			aria-busy={loading || undefined}
			className={cn(
				"inline-flex items-center justify-center gap-2 rounded-lg px-4 py-2.5 font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-60",
				VARIANTS[variant],
				className,
			)}
			{...props}
		>
			{loading ? <LoaderCircle className="size-5 animate-spin" aria-hidden="true" /> : icon}
			{children}
		</button>
	);
}
