import type { ReactNode } from "react";
import { cn } from "../lib/cn";

export interface Column<T> {
	key: string;
	header: string;
	render: (row: T) => ReactNode;
	className?: string;
}

export interface DataTableProps<T> {
	caption: string;
	columns: Column<T>[];
	rows: T[];
	rowKey: (row: T) => string;
	empty?: ReactNode;
	busy?: boolean;
}

/**
 * Tabla accesible. Por debajo de 768 px cada fila se muestra como tarjeta apilada con el nombre de
 * la columna delante de cada dato (CHK037), sin duplicar el DOM.
 */
export function DataTable<T>({ caption, columns, rows, rowKey, empty, busy = false }: DataTableProps<T>) {
	return (
		<div className="overflow-x-auto">
			<table className="w-full text-left text-sm max-md:block" aria-busy={busy || undefined}>
				<caption className="sr-only">{caption}</caption>
				<thead className="max-md:sr-only">
					<tr className="bg-superficie-sutil">
						{columns.map((column) => (
							<th key={column.key} scope="col" className={cn("px-4 py-3 font-semibold text-texto", column.className)}>
								{column.header}
							</th>
						))}
					</tr>
				</thead>
				<tbody className="max-md:block">
					{rows.length === 0 ? (
						<tr>
							<td colSpan={columns.length}>{empty}</td>
						</tr>
					) : (
						rows.map((row) => (
							<tr
								key={rowKey(row)}
								className="border-b border-texto/10 max-md:mb-3 max-md:block max-md:rounded-card max-md:border max-md:p-2"
							>
								{columns.map((column) => (
									<td
										key={column.key}
										data-label={column.header}
										className={cn(
											"px-4 py-3 align-middle max-md:flex max-md:gap-3 max-md:py-2 max-md:before:w-28 max-md:before:shrink-0 max-md:before:text-xs max-md:before:font-semibold max-md:before:text-texto-secundario max-md:before:content-[attr(data-label)]",
											column.className,
										)}
									>
										<div className="max-md:min-w-0 max-md:flex-1 max-md:break-words">{column.render(row)}</div>
									</td>
								))}
							</tr>
						))
					)}
				</tbody>
			</table>
		</div>
	);
}
