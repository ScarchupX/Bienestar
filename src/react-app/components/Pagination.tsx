import { Button } from "./Button";

const numberFormat = new Intl.NumberFormat("es-PE");

export interface PaginationProps {
	page: number;
	pageSize: number;
	total: number;
	totalPages: number;
	onPageChange: (page: number) => void;
	/** Sustantivo del conteo: "registros" por defecto. */
	noun?: string;
}

/** "Mostrando X a Y de Z registros" y "Página X de Y" con formato es-PE (CHK044). */
export function Pagination({ page, pageSize, total, totalPages, onPageChange, noun = "registros" }: PaginationProps) {
	const from = total === 0 ? 0 : (page - 1) * pageSize + 1;
	const to = Math.min(page * pageSize, total);
	const pages = Math.max(totalPages, 1);
	return (
		<nav aria-label="Paginación" className="flex flex-wrap items-center justify-between gap-3 pt-4 text-sm">
			<p className="text-texto-secundario" aria-live="polite">
				Mostrando {numberFormat.format(from)} a {numberFormat.format(to)} de {numberFormat.format(total)} {noun}
			</p>
			<div className="flex items-center gap-2">
				<Button variant="secondary" className="px-3 py-1.5 text-sm" disabled={page <= 1} onClick={() => onPageChange(page - 1)}>
					Anterior
				</Button>
				<span className="font-semibold text-texto">
					Página {numberFormat.format(page)} de {numberFormat.format(pages)}
				</span>
				<Button
					variant="secondary"
					className="px-3 py-1.5 text-sm"
					disabled={page >= pages}
					onClick={() => onPageChange(page + 1)}
				>
					Siguiente
				</Button>
			</div>
		</nav>
	);
}
