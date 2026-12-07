import { ShieldAlert } from "lucide-react";
import { Link } from "react-router";
import { EmptyState } from "../components/EmptyState";

/** Ruta interna que el rol no puede ver (FR-012). */
export function ForbiddenPage() {
	return (
		<section className="rounded-card bg-superficie shadow-card">
			<EmptyState
				icon={<ShieldAlert className="size-10" />}
				title="No tienes permiso para ver esta página"
				description="Tu rol no tiene acceso a esta sección. Si crees que es un error, comunícate con la Dirección de Bienestar Universitario."
				action={
					<Link to="/inicio" className="mt-2 font-semibold text-guinda-700 hover:underline">
						Ir a Inicio
					</Link>
				}
			/>
		</section>
	);
}
