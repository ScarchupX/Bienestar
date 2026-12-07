import { FileQuestion } from "lucide-react";
import { Link } from "react-router";
import { EmptyState } from "../components/EmptyState";

export function NotFoundPage() {
	return (
		<section className="rounded-card bg-superficie shadow-card">
			<EmptyState
				icon={<FileQuestion className="size-10" />}
				title="Página no encontrada"
				description="La dirección no existe o la sección aún no está disponible."
				action={
					<Link to="/inicio" className="mt-2 font-semibold text-guinda-700 hover:underline">
						Ir a Inicio
					</Link>
				}
			/>
		</section>
	);
}
