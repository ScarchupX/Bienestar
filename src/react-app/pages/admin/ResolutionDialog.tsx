/** Confirmación con motivo obligatorio para revocar o justificar (FR-001a, FR-007). */
import { fieldErrors } from "@shared/schemas/common";
import { resolutionInput } from "@shared/schemas/dbu";
import { useState, type FormEvent } from "react";
import { Button } from "../../components/Button";
import { Dialog } from "../../components/Dialog";
import { TextAreaField } from "../../components/TextAreaField";

export interface ResolutionDialogProps {
	title: string;
	description: string;
	confirmLabel: string;
	loading: boolean;
	serverError?: string;
	onClose: () => void;
	onConfirm: (reason: string) => void;
}

/** Se monta solo mientras está abierto: al cerrarlo se descarta lo escrito. */
export function ResolutionDialog({ title, description, confirmLabel, loading, serverError, onClose, onConfirm }: ResolutionDialogProps) {
	const [reason, setReason] = useState("");
	const [error, setError] = useState<string | null>(null);

	function submit(event: FormEvent<HTMLFormElement>) {
		event.preventDefault();
		const parsed = resolutionInput.safeParse({ reason });
		setError(parsed.success ? null : (fieldErrors(parsed.error).reason ?? null));
		if (parsed.success) onConfirm(parsed.data.reason);
	}

	return (
		<Dialog
			open
			title={title}
			description={description}
			onClose={onClose}
			footer={
				<>
					<Button variant="secondary" onClick={onClose}>
						Cancelar
					</Button>
					<Button type="submit" form="resolucion" loading={loading}>
						{confirmLabel}
					</Button>
				</>
			}
		>
			<form id="resolucion" noValidate onSubmit={submit} className="space-y-4">
				<TextAreaField
					label="Motivo"
					required
					maxLength={500}
					value={reason}
					onChange={(event) => setReason(event.target.value)}
					hint="Entre 10 y 500 caracteres. Solo lo ven los administradores."
					error={error}
					data-autofocus
				/>
				{serverError && (
					<p role="alert" className="rounded-lg bg-chip-alerta px-4 py-3 text-sm font-medium text-guinda-800">
						{serverError}
					</p>
				)}
			</form>
		</Dialog>
	);
}
