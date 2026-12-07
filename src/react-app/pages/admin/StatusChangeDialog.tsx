/** Confirmación de cambio de estado: nombra al usuario y la acción; motivo obligatorio (FR-030). */
import { changeStatusInput } from "@shared/schemas/users";
import { fieldErrors } from "@shared/schemas/common";
import type { UserStatus } from "@shared/schemas/users";
import { useState, type FormEvent } from "react";
import { useChangeStatus, type UserRow } from "../../api/admin";
import { Button } from "../../components/Button";
import { Dialog } from "../../components/Dialog";
import { TextAreaField } from "../../components/TextAreaField";
import { useToast } from "../../components/Toast";

export type StatusAction = "suspend" | "deactivate" | "activate";

const ACTIONS: Record<StatusAction, { verb: string; confirm: string; status: UserStatus; done: string; description: string }> = {
	suspend: {
		verb: "Suspender",
		confirm: "Suspender cuenta",
		status: "suspended",
		done: "La cuenta quedó suspendida.",
		description: "El usuario no podrá ingresar y sus sesiones abiertas se cerrarán de inmediato. La suspensión dura hasta que la reactives.",
	},
	deactivate: {
		verb: "Desactivar",
		confirm: "Desactivar cuenta",
		status: "inactive",
		done: "La cuenta quedó inactiva.",
		description: "Es una baja lógica: los datos se conservan, el usuario no podrá ingresar y sus sesiones se cerrarán de inmediato.",
	},
	activate: {
		verb: "Activar",
		confirm: "Activar cuenta",
		status: "active",
		done: "La cuenta está activa nuevamente.",
		description: "El usuario podrá ingresar otra vez con su contraseña anterior.",
	},
};

export interface StatusChangeDialogProps {
	/** Usuario sobre el que se actúa; `null` = cerrado. */
	user: UserRow | null;
	action: StatusAction;
	onClose: () => void;
}

export function StatusChangeDialog({ user, action, onClose }: StatusChangeDialogProps) {
	const config = ACTIONS[action];
	const change = useChangeStatus();
	const toast = useToast();
	const [reason, setReason] = useState("");
	const [error, setError] = useState<string | null>(null);
	const formId = `estado-${action}`;

	function close() {
		setReason("");
		setError(null);
		change.reset();
		onClose();
	}

	async function handleSubmit(event: FormEvent<HTMLFormElement>) {
		event.preventDefault();
		if (!user) return;
		const parsed = changeStatusInput.safeParse({
			status: config.status,
			reason: action === "activate" ? undefined : reason,
			version: user.version,
		});
		if (!parsed.success) {
			setError(fieldErrors(parsed.error).reason ?? null);
			return;
		}
		setError(null);
		try {
			await change.mutateAsync({
				id: user.id,
				status: config.status,
				reason: parsed.data.reason ?? undefined,
				version: user.version,
			});
			toast.show(config.done);
			close();
		} catch {
			// El mensaje del servidor se muestra en el diálogo.
		}
	}

	return (
		<Dialog
			open={user !== null}
			title={user ? `${config.verb} a ${user.fullName}` : ""}
			description={config.description}
			onClose={close}
			footer={
				<>
					<Button variant="secondary" onClick={close}>
						Cancelar
					</Button>
					<Button type="submit" form={formId} variant={action === "activate" ? "primary" : "danger"} loading={change.isPending}>
						{config.confirm}
					</Button>
				</>
			}
		>
			<form id={formId} noValidate onSubmit={handleSubmit} className="space-y-4">
				{action !== "activate" && (
					<TextAreaField
						label="Motivo"
						required
						maxLength={300}
						value={reason}
						onChange={(event) => setReason(event.target.value)}
						hint="Entre 5 y 300 caracteres. Queda registrado en el historial del usuario."
						error={error}
						data-autofocus
					/>
				)}
				{change.error && (
					<p role="alert" className="rounded-lg bg-chip-alerta px-4 py-3 text-sm font-medium text-guinda-800">
						{change.error.message}
					</p>
				)}
			</form>
		</Dialog>
	);
}
