import { LogOut, Menu, MessageSquareText } from "lucide-react";
import { Breadcrumbs, type Crumb } from "./Breadcrumbs";
import { NotificationBell } from "./NotificationBell";

/** Enlace externo a la Mesa de Partes Virtual de la UNSCH (FR-013). */
export const MESA_DE_PARTES_URL = "https://www.unsch.edu.pe/";

export interface TopbarUser {
	fullName: string;
	roleLabel: string;
	subtitle?: string | null;
	initials: string;
}

export interface TopbarProps {
	breadcrumbs: Crumb[];
	user?: TopbarUser;
	onOpenMenu?: () => void;
	menuOpen?: boolean;
	onLogout?: () => void;
	loggingOut?: boolean;
}

/** Barra superior blanca: migas de pan, Mesa de Partes, campana y usuario (FR-013). */
export function Topbar({ breadcrumbs, user, onOpenMenu, menuOpen = false, onLogout, loggingOut }: TopbarProps) {
	return (
		<header className="sticky top-0 z-20 flex items-center gap-3 border-b border-texto/10 bg-superficie px-4 py-3 sm:px-6">
			{onOpenMenu && (
				<button
					type="button"
					onClick={onOpenMenu}
					aria-label="Abrir menú"
					aria-expanded={menuOpen}
					aria-controls="barra-lateral"
					className="rounded-md p-2 text-guinda-700 hover:bg-superficie-sutil lg:hidden"
				>
					<Menu className="size-6" aria-hidden="true" />
				</button>
			)}
			<div className="hidden min-w-0 flex-1 md:block">
				<Breadcrumbs items={breadcrumbs} />
			</div>
			<div className="ml-auto flex items-center gap-2 sm:gap-4">
				<a
					href={MESA_DE_PARTES_URL}
					target="_blank"
					rel="noreferrer"
					className="hidden items-center gap-2 rounded-lg bg-superficie-sutil px-3 py-2 text-sm font-medium text-texto hover:bg-fondo sm:flex"
				>
					<MessageSquareText className="size-4" aria-hidden="true" />
					Mesa de Partes Virtual
					<span className="sr-only">(se abre en una pestaña nueva)</span>
				</a>
				<NotificationBell />
				{user && (
					<div className="flex items-center gap-3">
						<div className="hidden text-right xl:block">
							<p className="text-sm font-semibold uppercase">{user.fullName}</p>
							<p className="text-xs text-texto-secundario">
								{user.roleLabel}
								{user.subtitle ? ` · ${user.subtitle}` : ""}
							</p>
						</div>
						<span
							aria-hidden="true"
							className="grid size-10 place-items-center rounded-full bg-chip-rosa font-semibold text-guinda-700"
						>
							{user.initials}
						</span>
					</div>
				)}
				{onLogout && (
					<button
						type="button"
						onClick={onLogout}
						disabled={loggingOut}
						className="flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium text-rojo-600 hover:bg-superficie-sutil disabled:opacity-60"
					>
						<LogOut className="size-4" aria-hidden="true" />
						<span className="max-sm:sr-only">Cerrar sesión</span>
					</button>
				)}
			</div>
		</header>
	);
}
