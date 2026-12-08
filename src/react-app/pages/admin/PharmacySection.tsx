/** "Farmacia e Inventario": catálogo, lotes, alertas, bajas y kardex (CU-18; RN12). */
import { formatDate } from "@shared/datetime";
import type { Lot, MedicationStock } from "@shared/pharmacy";
import { ClipboardCheck, Pill, Plus, Search } from "lucide-react";
import { useState } from "react";
import { useSearchParams } from "react-router";
import { useMedications } from "../../api/pharmacy";
import { Button } from "../../components/Button";
import { EmptyState } from "../../components/EmptyState";
import { Pagination } from "../../components/Pagination";
import { StatusChip } from "../../components/StatusChip";
import { TextField } from "../../components/TextField";
import { DispenseDialog } from "./DispenseDialog";
import { KardexDialog } from "./KardexDialog";
import { LotDialog, MedicationDialog, WriteoffDialog } from "./PharmacyDialogs";

type Open =
	| { kind: "dispense" }
	| { kind: "medication"; medication: MedicationStock | null }
	| { kind: "lot" | "kardex"; medication: MedicationStock }
	| { kind: "writeoff"; medication: MedicationStock; lot: Lot };

const SMALL = "px-3 py-1.5 text-sm";

function MedicationItem({ medication, onOpen }: { medication: MedicationStock; onOpen: (open: Open) => void }) {
	return (
		<li className="rounded-lg bg-superficie-sutil p-4">
			<div className="flex flex-wrap items-start justify-between gap-3">
				<div className="min-w-0">
					<p className="flex flex-wrap items-center gap-2">
						<span className="font-semibold text-texto">{medication.name}</span>
						{medication.lowStock && <StatusChip label="Stock mínimo" tone="danger" dot />}
					</p>
					<p className="text-sm text-texto-secundario">
						{medication.code} · {medication.presentation} · Disponible: {medication.available} (mínimo {medication.minStock})
					</p>
				</div>
				<div className="flex flex-wrap gap-2">
					<Button className={SMALL} onClick={() => onOpen({ kind: "lot", medication })}>
						Ingresar lote
					</Button>
					<Button variant="secondary" className={SMALL} onClick={() => onOpen({ kind: "medication", medication })}>
						Editar
					</Button>
					<Button variant="secondary" className={SMALL} onClick={() => onOpen({ kind: "kardex", medication })}>
						Kardex
					</Button>
				</div>
			</div>
			<ul className="mt-2 divide-y divide-texto/10">
				{medication.lots
					.filter((lot) => lot.quantity > 0)
					.map((lot) => (
						<li key={lot.id} className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm">
							<span className="flex flex-wrap items-center gap-2">
								<span className="text-texto">
									Lote {lot.number} · {lot.quantity} unidades · vence el {formatDate(lot.expiresAt - 1)}
								</span>
								{lot.expired && <StatusChip label="Vencido" tone="danger" />}
								{lot.expiringSoon && <StatusChip label="Por vencer" tone="warning" />}
							</span>
							<Button
								variant="ghost"
								className={SMALL}
								aria-label={`Dar de baja el lote ${lot.number}`}
								onClick={() => onOpen({ kind: "writeoff", medication, lot })}
							>
								Dar de baja
							</Button>
						</li>
					))}
			</ul>
		</li>
	);
}

export function PharmacySection() {
	const [params] = useSearchParams();
	const [q, setQ] = useState("");
	const [page, setPage] = useState(1);
	const [open, setOpen] = useState<Open | null>(null);
	// "Ver ítems" del panel llega con `?alertas=1` (FR-021).
	const fromPanel = params.get("alertas") === "1";
	const [alert, setAlert] = useState(fromPanel);
	const [seen, setSeen] = useState(fromPanel);
	if (fromPanel !== seen) {
		setSeen(fromPanel);
		setAlert(fromPanel);
		setPage(1);
	}
	const medications = useMedications({ q, alert, page });
	const close = () => setOpen(null);

	return (
		<section id="farmacia" aria-labelledby="farmacia-titulo" className="scroll-mt-24 space-y-5 rounded-card bg-superficie p-5 shadow-card sm:p-6">
			<div className="flex flex-wrap items-start justify-between gap-3">
				<div className="flex gap-3">
					<Pill className="mt-1 size-6 shrink-0 text-guinda-700" aria-hidden="true" />
					<div>
						<h2 id="farmacia-titulo" className="font-serif text-2xl font-bold text-texto">
							Farmacia e Inventario
						</h2>
						<p className="mt-1 text-sm text-texto-secundario">Existencias por lote, alertas de stock y vencimiento, y kardex.</p>
					</div>
				</div>
				<div className="flex flex-wrap gap-2">
					<Button
						variant="secondary"
						icon={<ClipboardCheck className="size-5" aria-hidden="true" />}
						onClick={() => setOpen({ kind: "dispense" })}
					>
						Dispensar receta
					</Button>
					<Button icon={<Plus className="size-5" aria-hidden="true" />} onClick={() => setOpen({ kind: "medication", medication: null })}>
						Nuevo medicamento
					</Button>
				</div>
			</div>
			<div className="flex flex-wrap items-end gap-4">
				<TextField
					label="Buscar por código o nombre"
					type="search"
					className="w-full max-w-sm"
					leadingIcon={<Search className="size-4" />}
					value={q}
					onChange={(event) => {
						setQ(event.target.value);
						setPage(1);
					}}
				/>
				<label className="flex items-center gap-2 py-3 text-sm font-semibold text-texto">
					<input
						type="checkbox"
						className="size-4 accent-guinda-700"
						checked={alert}
						onChange={(event) => {
							setAlert(event.target.checked);
							setPage(1);
						}}
					/>
					Solo con alertas
				</label>
			</div>
			{medications.isError && (
				<p role="alert" className="text-rojo-600">
					{medications.error.message}
				</p>
			)}
			{medications.isPending && (
				<p role="status" className="py-6 text-center text-texto-secundario">
					Cargando inventario…
				</p>
			)}
			{medications.data?.items.length === 0 && <EmptyState title="No hay medicamentos con este filtro" />}
			<ul className="space-y-3">
				{medications.data?.items.map((medication) => <MedicationItem key={medication.id} medication={medication} onOpen={setOpen} />)}
			</ul>
			{medications.data && medications.data.meta.total > 0 && (
				<Pagination {...medications.data.meta} onPageChange={setPage} noun="medicamentos" />
			)}
			{open?.kind === "dispense" && <DispenseDialog onClose={close} />}
			{open?.kind === "medication" && <MedicationDialog medication={open.medication} onClose={close} />}
			{open?.kind === "lot" && <LotDialog medication={open.medication} onClose={close} />}
			{open?.kind === "writeoff" && <WriteoffDialog medication={open.medication} lot={open.lot} onClose={close} />}
			{open?.kind === "kardex" && <KardexDialog medication={open.medication} onClose={close} />}
		</section>
	);
}
