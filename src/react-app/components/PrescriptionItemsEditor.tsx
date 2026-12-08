/** Ítems de una receta (FR-020, FR-021): sin vencidos ni repetidos; el stock bajo solo avisa. */
import { ITEM_LIMIT, type Medication, type PrescriptionItemDraft } from "@shared/clinical";
import { Plus, Trash2 } from "lucide-react";
import { Button } from "./Button";
import { CatalogCombobox } from "./CatalogCombobox";
import { TextField } from "./TextField";

const TEXTS = [
	["dose", "Dosis"],
	["frequency", "Frecuencia"],
	["duration", "Duración"],
] as const;

export function PrescriptionItemsEditor({
	medications,
	items,
	errors,
	onChange,
	alreadyPrescribed,
}: {
	medications: Medication[];
	items: PrescriptionItemDraft[];
	errors: Record<string, string>;
	onChange: (items: PrescriptionItemDraft[]) => void;
	/** Medicamentos de otras recetas vigentes de la consulta: se avisa sin impedirlo (FR-022a). */
	alreadyPrescribed?: Set<string>;
}) {
	const set = (index: number, change: PrescriptionItemDraft) =>
		onChange(items.map((item, position) => (position === index ? { ...item, ...change } : item)));

	return (
		<div className="space-y-4">
			{items.map((item, index) => {
				const number = index + 1;
				const chosen = medications.find((medication) => medication.id === item.medicationId);
				const error = (key: string) => errors[`prescriptionItems.${index}.${key}`] ?? errors[`items.${index}.${key}`];
				const options = medications.map((medication) => {
					const repeated = items.some((other, position) => position !== index && other.medicationId === medication.id);
					const note = medication.expired ? " (vencido)" : repeated ? " (ya está en la receta)" : "";
					return {
						value: medication.id,
						label: `${medication.name} - ${medication.presentation}${note}`,
						disabled: note !== "",
					};
				});
				return (
					<fieldset key={index} className="space-y-3 rounded-lg p-3 ring-1 ring-texto/15">
						<legend className="px-1 text-sm font-semibold text-texto">Ítem {number}</legend>
						<CatalogCombobox
							label={`Medicamento ${number}`}
							options={options}
							value={item.medicationId}
							error={error("medicationId")}
							onChange={(medicationId) => set(index, { medicationId })}
						/>
						{chosen?.lowStock && (
							<p className="rounded-lg bg-advertencia-fondo px-3 py-2 text-sm text-advertencia-texto">
								Stock bajo en farmacia. Puedes recetarlo igual.
							</p>
						)}
						{item.medicationId && alreadyPrescribed?.has(item.medicationId) && (
							<p className="rounded-lg bg-advertencia-fondo px-3 py-2 text-sm text-advertencia-texto">
								Este medicamento ya figura en otra receta vigente de la consulta.
							</p>
						)}
						<div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
							{TEXTS.map(([key, label]) => (
								<TextField
									key={key}
									label={label}
									maxLength={100}
									value={item[key] ?? ""}
									error={error(key)}
									onChange={(event) => set(index, { [key]: event.target.value })}
								/>
							))}
							<TextField
								label="Cantidad"
								type="number"
								inputMode="numeric"
								value={item.quantity ?? ""}
								error={error("quantity")}
								onChange={(event) => set(index, { quantity: event.target.value === "" ? null : Number(event.target.value) })}
							/>
						</div>
						<Button
							variant="ghost"
							icon={<Trash2 className="size-4" aria-hidden="true" />}
							aria-label={`Quitar medicamento ${number}`}
							onClick={() => onChange(items.filter((_, position) => position !== index))}
						>
							Quitar
						</Button>
					</fieldset>
				);
			})}
			<Button
				variant="secondary"
				icon={<Plus className="size-4" aria-hidden="true" />}
				disabled={items.length >= ITEM_LIMIT}
				onClick={() => onChange([...items, {}])}
			>
				Agregar medicamento
			</Button>
		</div>
	);
}
