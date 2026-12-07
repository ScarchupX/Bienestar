import type { ReactNode } from "react";
import { cn } from "../lib/cn";

/** Fondo de las páginas públicas (login, recuperación, activación): sin barra lateral ni superior. */
export function PublicLayout({ children, wide = false }: { children: ReactNode; wide?: boolean }) {
	return (
		<div className="min-h-screen bg-puntos">
			<main
				id="contenido"
				className={cn(
					"mx-auto flex min-h-screen w-full flex-col justify-center gap-6 px-4 py-10 sm:px-6",
					wide ? "max-w-6xl lg:flex-row lg:items-start lg:py-16" : "max-w-xl",
				)}
			>
				{children}
			</main>
		</div>
	);
}

/** Tarjeta institucional con escudo y encabezado de la universidad (07-login.png). */
export function InstitutionalCard({
	children,
	subtitle,
	className,
}: {
	children: ReactNode;
	subtitle?: string;
	className?: string;
}) {
	return (
		<section
			className={cn(
				"w-full overflow-hidden rounded-card bg-superficie shadow-card",
				"border-t-4 border-guinda-800",
				className,
			)}
		>
			<div className="px-6 pt-8 pb-8 sm:px-10">
				<header className="text-center">
					<div className="mx-auto mb-4 flex size-24 items-center justify-center rounded-xl bg-superficie-sutil">
						<img src="/escudo.svg" alt="Escudo de la UNSCH" className="size-20" />
					</div>
					<p className="text-xs font-bold tracking-[0.2em] text-rojo-600">FUNDADA EN 1677 • AYACUCHO, PERÚ</p>
					<h1 className="mt-2 font-serif text-3xl leading-tight font-bold text-guinda-900 sm:text-4xl">
						Universidad Nacional de San Cristóbal de Huamanga
					</h1>
					<p className="mt-3 text-lg text-guinda-800">Dirección de Bienestar Universitario</p>
					<p className="mt-2 inline-flex items-center gap-2 rounded-full bg-superficie-sutil px-4 py-1 text-xs font-semibold tracking-wider text-texto">
						<span className="size-1.5 rounded-full bg-guinda-800" aria-hidden="true" />
						{subtitle ?? "SISTEMA INTEGRADO DE CITAS MÉDICAS"}
					</p>
				</header>
				<div className="mt-8">{children}</div>
			</div>
		</section>
	);
}
