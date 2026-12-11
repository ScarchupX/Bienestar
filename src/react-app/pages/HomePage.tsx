/** Página de inicio de cada rol: bienvenida y accesos directos a su menú (FR-015). */
import { MENU_BY_ROLE } from "@shared/roles";
import { ArrowRight } from "lucide-react";
import { Link, Navigate } from "react-router";
import { useSession } from "../api/session";
import { MENU_ICONS } from "../layout/menuIcons";
import { StudentHome } from "./StudentHome";

export function HomePage() {
	const { data } = useSession();
	if (!data) return null;
	const { user } = data;
	if (user.role === "student") return <StudentHome firstName={user.firstNames} />;
	// El inicio del administrador es su panel (feature 005: FR-007a).
	if (user.role === "admin") return <Navigate to="/admin" replace />;
	const shortcuts = MENU_BY_ROLE[user.role].filter((item) => item.available && item.path !== "/inicio");
	const upcoming = MENU_BY_ROLE[user.role].filter((item) => !item.available);

	return (
		<div className="mx-auto max-w-5xl space-y-6">
			<section className="rounded-card bg-degradado-guinda p-6 text-blanco shadow-card sobre-guinda sm:p-8">
				<p className="text-sm tracking-wider uppercase">{user.roleLabel}</p>
				<h1 className="mt-2 font-serif text-3xl font-bold">Bienvenido(a), {user.firstNames.split(" ")[0]}</h1>
				<p className="mt-2 max-w-2xl text-blanco/90">
					Sistema de Gestión de Citas de la Dirección de Bienestar Universitario de la UNSCH.
					{user.subtitle ? ` ${user.subtitle}.` : ""}
				</p>
			</section>

			<section aria-labelledby="accesos-directos">
				<h2 id="accesos-directos" className="mb-3 font-serif text-xl font-bold text-texto">
					Accesos directos
				</h2>
				<ul className="grid gap-4 sm:grid-cols-2">
					{shortcuts.map((item) => {
						const Icon = MENU_ICONS[item.icon];
						return (
							<li key={item.path}>
								<Link
									to={item.path}
									className="flex items-center gap-4 rounded-card bg-superficie p-5 shadow-card hover:ring-2 hover:ring-guinda-700/30"
								>
									<span className="grid size-12 place-items-center rounded-full bg-chip-rosa text-guinda-700">
										<Icon className="size-6" aria-hidden="true" />
									</span>
									<span className="flex-1 font-semibold text-texto">{item.label}</span>
									<ArrowRight className="size-5 text-texto-secundario" aria-hidden="true" />
								</Link>
							</li>
						);
					})}
				</ul>
			</section>

			{upcoming.length > 0 && (
				<section aria-labelledby="proximamente" className="rounded-card bg-superficie p-5 shadow-card">
					<h2 id="proximamente" className="font-semibold text-texto">
						Próximamente
					</h2>
					<p className="mt-1 text-sm text-texto-secundario">
						Estos módulos se habilitarán en las siguientes versiones: {upcoming.map((item) => item.label).join(", ")}.
					</p>
				</section>
			)}
		</div>
	);
}
