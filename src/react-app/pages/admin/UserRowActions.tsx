/** Acciones por fila: botones de solo ícono con nombre accesible y tooltip (CHK043). */
import { History, KeyRound, Lock, LockOpen, MailPlus, Pencil, UserX } from "lucide-react";
import type { ReactNode } from "react";
import { useSendLink, type UserRow } from "../../api/admin";
import { useSession } from "../../api/session";
import { useToast } from "../../components/Toast";
import type { StatusAction } from "./StatusChangeDialog";

export interface UserRowActionsProps {
	user: UserRow;
	onEdit: (user: UserRow) => void;
	onStatus: (user: UserRow, action: StatusAction) => void;
	onHistory: (user: UserRow) => void;
}

function IconButton({ label, onClick, children, disabled }: { label: string; onClick: () => void; children: ReactNode; disabled?: boolean }) {
	return (
		<button
			type="button"
			onClick={onClick}
			aria-label={label}
			title={label}
			disabled={disabled}
			className="grid size-9 place-items-center rounded-md text-texto-secundario hover:bg-superficie-sutil hover:text-guinda-700 disabled:opacity-50"
		>
			{children}
		</button>
	);
}

export function UserRowActions({ user, onEdit, onStatus, onHistory }: UserRowActionsProps) {
	const sendLink = useSendLink();
	const toast = useToast();
	const name = user.fullName;
	// Nadie cambia el estado de su propia cuenta (FR-031): no se ofrecen esas acciones.
	const self = useSession().data?.user.id === user.id;

	async function send(type: "activation" | "reset") {
		try {
			await sendLink.mutateAsync({ id: user.id, type });
			toast.show(
				type === "activation"
					? "Se envió un nuevo enlace de activación (revisa la bandeja simulada)."
					: "Se envió el enlace de restablecimiento (revisa la bandeja simulada).",
			);
		} catch (error) {
			toast.show((error as Error).message, "error");
		}
	}

	return (
		<div className="flex flex-wrap items-center gap-1 md:flex-nowrap md:justify-end">
			<IconButton label={`Editar a ${name}`} onClick={() => onEdit(user)}>
				<Pencil className="size-4" aria-hidden="true" />
			</IconButton>
			{self ? null : user.status === "active" ? (
				<IconButton label={`Suspender a ${name}`} onClick={() => onStatus(user, "suspend")}>
					<Lock className="size-4" aria-hidden="true" />
				</IconButton>
			) : (
				<IconButton label={`Activar a ${name}`} onClick={() => onStatus(user, "activate")}>
					<LockOpen className="size-4" aria-hidden="true" />
				</IconButton>
			)}
			{!self && user.status !== "inactive" && (
				<IconButton label={`Desactivar a ${name}`} onClick={() => onStatus(user, "deactivate")}>
					<UserX className="size-4" aria-hidden="true" />
				</IconButton>
			)}
			{user.activationPending ? (
				<IconButton label={`Reenviar activación a ${name}`} onClick={() => void send("activation")} disabled={sendLink.isPending}>
					<MailPlus className="size-4" aria-hidden="true" />
				</IconButton>
			) : (
				<IconButton
					label={`Enviar enlace de restablecimiento a ${name}`}
					onClick={() => void send("reset")}
					disabled={sendLink.isPending}
				>
					<KeyRound className="size-4" aria-hidden="true" />
				</IconButton>
			)}
			<IconButton label={`Historial de ${name}`} onClick={() => onHistory(user)}>
				<History className="size-4" aria-hidden="true" />
			</IconButton>
		</div>
	);
}
