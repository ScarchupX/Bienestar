import { ChevronDown } from "lucide-react";
import { forwardRef, useId, type ReactNode, type SelectHTMLAttributes } from "react";
import { cn } from "../lib/cn";

export interface SelectFieldProps extends Omit<SelectHTMLAttributes<HTMLSelectElement>, "id"> {
	label: string;
	hint?: string;
	error?: string | null;
	children: ReactNode;
	id?: string;
}

/** Lista desplegable nativa con label visible y error asociado (FR-020). */
export const SelectField = forwardRef<HTMLSelectElement, SelectFieldProps>(function SelectField(
	{ label, hint, error, id, className, children, ...props },
	ref,
) {
	const autoId = useId();
	const selectId = id ?? autoId;
	const hintId = hint ? `${selectId}-ayuda` : undefined;
	const errorId = error ? `${selectId}-error` : undefined;
	return (
		<div className={className}>
			<label htmlFor={selectId} className="mb-1.5 block text-sm font-semibold text-texto">
				{label}
				{props.required && <span aria-hidden="true"> *</span>}
			</label>
			<div
				className={cn(
					"relative flex items-center rounded-lg bg-superficie-sutil ring-1 focus-within:ring-2 focus-within:ring-guinda-700",
					error ? "ring-rojo-600" : "ring-texto/15",
				)}
			>
				<select
					ref={ref}
					id={selectId}
					aria-invalid={error ? true : undefined}
					aria-describedby={[hintId, errorId].filter(Boolean).join(" ") || undefined}
					className="w-full appearance-none bg-transparent py-3 pr-10 pl-3 text-texto outline-none disabled:cursor-not-allowed"
					{...props}
				>
					{children}
				</select>
				<ChevronDown className="pointer-events-none absolute right-3 size-4 text-texto-secundario" aria-hidden="true" />
			</div>
			{hint && (
				<p id={hintId} className="mt-1 text-xs text-texto-secundario">
					{hint}
				</p>
			)}
			{error && (
				<p id={errorId} className="mt-1 text-sm font-medium text-rojo-600">
					{error}
				</p>
			)}
		</div>
	);
});
