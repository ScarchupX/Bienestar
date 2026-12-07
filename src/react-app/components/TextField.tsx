import { forwardRef, useId, type InputHTMLAttributes, type ReactNode } from "react";
import { cn } from "../lib/cn";

export interface TextFieldProps extends Omit<InputHTMLAttributes<HTMLInputElement>, "id"> {
	label: string;
	/** Texto de ayuda visible debajo del campo. */
	hint?: string;
	error?: string | null;
	leadingIcon?: ReactNode;
	trailing?: ReactNode;
	/** Contenido extra junto al label (p. ej. un enlace). */
	labelAside?: ReactNode;
	id?: string;
}

/** Campo con label visible; el error se asocia con aria-describedby y aria-invalid (FR-020). */
export const TextField = forwardRef<HTMLInputElement, TextFieldProps>(function TextField(
	{ label, hint, error, leadingIcon, trailing, labelAside, id, className, ...props },
	ref,
) {
	const autoId = useId();
	const inputId = id ?? autoId;
	const hintId = hint ? `${inputId}-ayuda` : undefined;
	const errorId = error ? `${inputId}-error` : undefined;
	const describedBy = [hintId, errorId].filter(Boolean).join(" ") || undefined;

	return (
		<div className={className}>
			<div className="mb-1.5 flex items-center justify-between gap-2">
				<label htmlFor={inputId} className="text-sm font-semibold text-texto">
					{label}
					{props.required && <span aria-hidden="true"> *</span>}
				</label>
				{labelAside}
			</div>
			<div
				className={cn(
					"flex items-center gap-2 rounded-lg bg-superficie-sutil px-3 ring-1 focus-within:ring-2 focus-within:ring-guinda-700",
					error ? "ring-rojo-600" : "ring-texto/15",
				)}
			>
				{leadingIcon && (
					<span className="text-texto-secundario" aria-hidden="true">
						{leadingIcon}
					</span>
				)}
				<input
					ref={ref}
					id={inputId}
					aria-invalid={error ? true : undefined}
					aria-describedby={describedBy}
					className="w-full min-w-0 bg-transparent py-3 text-texto outline-none placeholder:text-texto-secundario disabled:cursor-not-allowed read-only:text-texto-secundario"
					{...props}
				/>
				{trailing}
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
