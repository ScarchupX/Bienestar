import { Landmark, X } from "lucide-react";
import { NavLink } from "react-router";
import type { MenuItem } from "@shared/roles";
import { cn } from "../lib/cn";
import { MENU_ICONS } from "./menuIcons";

export interface SidebarProps {
	items: MenuItem[];
	roleLabel?: string;
	/** Código visible del usuario (código de estudiante, CMP o cargo). */
	userCode?: string | null;
	version: string;
	/** En pantallas < 1024 px la barra se muestra como panel superpuesto. */
	open?: boolean;
	onClose?: () => void;
}

/** Barra lateral institucional guinda (FR-011, FR-013, diseno-ui.md). */
export function Sidebar({ items, roleLabel, userCode, version, open = false, onClose }: SidebarProps) {
	return (
		<>
			{open && (
				<div
					className="fixed inset-0 z-30 bg-texto/50 lg:hidden"
					aria-hidden="true"
					onClick={onClose}
				/>
			)}
			<aside
				id="barra-lateral"
				className={cn(
					"sobre-guinda fixed inset-y-0 left-0 z-40 flex w-[min(20rem,85vw)] flex-col bg-guinda-700 text-blanco transition-transform lg:sticky lg:top-0 lg:h-screen lg:w-64 xl:w-[22.5rem] lg:translate-x-0",
					open ? "translate-x-0" : "-translate-x-full max-lg:invisible",
				)}
			>
				<div className="flex items-start justify-between gap-3 px-6 pt-6 pb-5">
					<div className="flex items-center gap-3">
						<img src="/escudo-unsch.png" alt="" className="h-14 w-12 rounded-lg bg-blanco object-contain p-1" />
						<div>
							<p className="font-serif text-2xl leading-tight font-bold">UNSCH</p>
							<p className="text-xs tracking-wide uppercase">Bienestar Universitario</p>
						</div>
					</div>
					{onClose && (
						<button
							type="button"
							onClick={onClose}
							className="rounded-md p-1 lg:hidden"
							aria-label="Cerrar menú"
						>
							<X className="size-5" aria-hidden="true" />
						</button>
					)}
				</div>

				{roleLabel && (
					<div className="mx-4 mb-4 rounded-lg bg-guinda-900 px-4 py-3 text-xs">
						<div className="flex items-center justify-between gap-2 uppercase">
							<span className="tracking-wide">Rol activo</span>
							{userCode && <span>ID: {userCode}</span>}
						</div>
						<p className="mt-1 text-sm font-semibold">{roleLabel}</p>
					</div>
				)}

				<nav aria-label="Menú principal" className="flex-1 overflow-y-auto px-3">
					<ul className="space-y-1">
						{items.map((item) => {
							const Icon = MENU_ICONS[item.icon];
							if (!item.available) {
								return (
									<li key={item.path}>
										<span
											aria-disabled="true"
											className="flex items-center gap-3 rounded-lg px-4 py-3 text-blanco/80"
										>
											<Icon className="size-5 shrink-0" aria-hidden="true" />
											<span className="flex-1">{item.label}</span>
											<span className="rounded-full bg-guinda-900 px-2 py-0.5 text-xs">
												Próximamente
											</span>
										</span>
									</li>
								);
							}
							return (
								<li key={item.path}>
									<NavLink
										to={item.path}
										end={item.path === "/admin"}
										onClick={onClose}
										className={({ isActive }) =>
											cn(
												"flex items-center gap-3 rounded-lg px-4 py-3 font-semibold hover:bg-guinda-900",
												isActive && "bg-rojo-500",
											)
										}
									>
										<Icon className="size-5 shrink-0" aria-hidden="true" />
										<span>{item.label}</span>
									</NavLink>
								</li>
							);
						})}
					</ul>
				</nav>

				<footer className="flex items-center justify-between bg-guinda-900 px-5 py-4 text-xs">
					<div>
						<p className="flex items-center gap-2">
							<Landmark className="size-4" aria-hidden="true" />
							UNSCH Fundada 1677
						</p>
						<p className="mt-1 text-blanco/80">Ayacucho, Perú</p>
					</div>
					<span className="rounded bg-guinda-800 px-2 py-1 font-semibold">v{version}</span>
				</footer>
			</aside>
		</>
	);
}
