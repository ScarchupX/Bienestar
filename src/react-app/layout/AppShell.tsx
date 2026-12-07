import { useState, type ReactNode } from "react";
import type { MenuItem } from "@shared/roles";
import type { Crumb } from "./Breadcrumbs";
import { Sidebar } from "./Sidebar";
import { Topbar, type TopbarUser } from "./Topbar";

export interface AppShellProps {
	menu: MenuItem[];
	breadcrumbs: Crumb[];
	user?: TopbarUser;
	userCode?: string | null;
	onLogout?: () => void;
	loggingOut?: boolean;
	children: ReactNode;
}

/** Estructura institucional común de toda página protegida (FR-013). */
export function AppShell({ menu, breadcrumbs, user, userCode, onLogout, loggingOut, children }: AppShellProps) {
	const [menuOpen, setMenuOpen] = useState(false);

	return (
		<div className="min-h-screen bg-fondo lg:flex">
			<a
				href="#contenido"
				className="sr-only z-50 rounded bg-superficie px-4 py-2 text-guinda-700 focus:not-sr-only focus:fixed focus:top-2 focus:left-2"
			>
				Saltar al contenido
			</a>
			<Sidebar
				items={menu}
				roleLabel={user?.roleLabel}
				userCode={userCode}
				version={__APP_VERSION__}
				open={menuOpen}
				onClose={() => setMenuOpen(false)}
			/>
			<div className="flex min-w-0 flex-1 flex-col">
				<Topbar
					breadcrumbs={breadcrumbs}
					user={user}
					onOpenMenu={() => setMenuOpen(true)}
					menuOpen={menuOpen}
					onLogout={onLogout}
					loggingOut={loggingOut}
				/>
				<main id="contenido" tabIndex={-1} className="flex-1 px-4 py-6 sm:px-6 lg:px-8">
					{children}
				</main>
			</div>
		</div>
	);
}
