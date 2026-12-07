import { forwardRef, useId, type TextareaHTMLAttributes } from "react";
import { cn } from "../lib/cn";

export interface TextAreaFieldProps extends Omit<TextareaHTMLAttributes<HTMLTextAreaElement>, "id"> {
	label: string;
	hint?: string;
	error?: string | null;
	id?: string;
}

/** Área de texto con label visible y error asociado (FR-020). */
export const TextAreaField = forwardRef<HTMLTextAreaElement, TextAreaFieldProps>(function TextAreaField(
	{ label, hint, error, id, className, ...props },
	ref,
) {
	const autoId = useId();
	const fieldId = id ?? autoId;
	const hintId = hint ? `${fieldId}-ayuda` : undefined;
	const errorId = error ? `${fieldId}-error` : undefined;
	return (
		<div className={className}>
			<label htmlFor={fieldId} className="mb-1.5 block text-sm font-semibold text-texto">
				{label}
				{props.required && <span aria-hidden="true"> *</span>}
			</label>
			<textarea
				ref={ref}
				id={fieldId}
				aria-invalid={error ? true : undefined}
				aria-describedby={[hintId, errorId].filter(Boolean).join(" ") || undefined}
				className={cn(
					"min-h-24 w-full rounded-lg bg-superficie-sutil px-3 py-2 text-texto ring-1 outline-none focus:ring-2 focus:ring-guinda-700",
					error ? "ring-rojo-600" : "ring-texto/15",
				)}
				{...props}
			/>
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
