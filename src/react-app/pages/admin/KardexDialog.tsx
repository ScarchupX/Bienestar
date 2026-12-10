/** Movimientos de un medicamento, con descarga CSV (FR-020). */
import { formatDateTime } from "@shared/datetime";
import { MOVEMENT_LABELS, type KardexEntry, type MedicationStock } from "@shared/pharmacy";
import { Download } from "lucide-react";
import { useState } from "react";
import { kardexCsvUrl, useKardex } from "../../api/pharmacy";
import { DataTable, type Column } from "../../components/DataTable";
import { Dialog } from "../../components/Dialog";
import { EmptyState } from "../../components/EmptyState";
import { Pagination } from "../../components/Pagination";

const COLUMNS: Column<KardexEntry & { key: string }>[] = [
	{ key: "date", header: "Fecha", render: (item) => formatDateTime(item.createdAt) },
	{ key: "type", header: "Tipo", render: (item) => MOVEMENT_LABELS[item.type] },
	{ key: "lot", header: "Lote", render: (item) => item.lotNumber },
	{ key: "quantity", header: "Cantidad", render: (item) => (item.quantity > 0 ? `+${item.quantity}` : item.quantity) },
	{ key: "balance", header: "Saldo", render: (item) => item.balance },
	{ key: "reference", header: "Referencia", render: (item) => item.reference ?? "—" },
	{ key: "actor", header: "Autor", render: (item) => item.actor ?? "Sistema" },
];

export function KardexDialog({ medication, onClose }: { medication: MedicationStock; onClose: () => void }) {
	const [page, setPage] = useState(1);
	const kardex = useKardex(medication.id, page);
	return (
		<Dialog open size="lg" title={`Kardex de ${medication.name}`} description={medication.presentation} onClose={onClose}>
			<a href={kardexCsvUrl(medication.id)} download className="mb-3 inline-flex items-center gap-2 font-semibold text-guinda-700 hover:underline">
				<Download className="size-4" aria-hidden="true" />
				Descargar CSV
			</a>
			{kardex.isError ? (
				<p role="alert" className="text-rojo-600">
					{kardex.error.message}
				</p>
			) : !kardex.data ? (
				<p role="status" className="text-texto-secundario">
					Cargando movimientos…
				</p>
			) : (
				<>
					<DataTable
						caption={`Movimientos de ${medication.name}`}
						columns={COLUMNS}
						rows={kardex.data.items.map((item, index) => ({ ...item, key: `${page}-${index}` }))}
						rowKey={(item) => item.key}
						empty={<EmptyState title="Aún no hay movimientos" />}
					/>
					{kardex.data.meta.total > 0 && <Pagination {...kardex.data.meta} onPageChange={setPage} noun="movimientos" />}
				</>
			)}
		</Dialog>
	);
}
