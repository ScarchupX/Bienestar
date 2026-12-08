/** Formularios de la farmacia: medicamento, ingreso de lote y baja (FR-015, FR-018). */
import type { Lot, MedicationStock } from "@shared/pharmacy";
import { fieldErrors } from "@shared/schemas/common";
import { lotInput, medicationInput, writeoffInput } from "@shared/schemas/dbu";
import { useState, type FormEvent, type ReactNode } from "react";
import type { z } from "zod";
import { addLot, saveMedication, usePharmacyMutation, writeOffLot } from "../../api/pharmacy";
import { Button } from "../../components/Button";
import { Dialog } from "../../components/Dialog";
import { TextField } from "../../components/TextField";
import { useToast } from "../../components/Toast";

/** Valida con el esquema compartido, envía y cierra; los errores del servidor se quedan en el diálogo. */
function FormDialog<TInput>({
	title,
	confirmLabel,
	schema,
	values,
	done,
	send,
	onClose,
	children,
}: {
	title: string;
	confirmLabel: string;
	schema: z.ZodType<TInput>;
	values: unknown;
	done: string;
	send: (input: TInput) => Promise<unknown>;
	onClose: () => void;
	children: (errors: Record<string, string | undefined>) => ReactNode;
}) {
	const [errors, setErrors] = useState<Record<string, string | undefined>>({});
	const mutation = usePharmacyMutation(send);
	const toast = useToast();

	function submit(event: FormEvent<HTMLFormElement>) {
		event.preventDefault();
		const parsed = schema.safeParse(values);
		setErrors(parsed.success ? {} : fieldErrors(parsed.error));
		if (!parsed.success) return;
		mutation.mutate(parsed.data, {
			onSuccess: () => {
				toast.show(done);
				onClose();
			},
		});
	}

	return (
		<Dialog
			open
			title={title}
			onClose={onClose}
			footer={
				<>
					<Button variant="secondary" onClick={onClose}>
						Cancelar
					</Button>
					<Button type="submit" form="formulario-farmacia" loading={mutation.isPending}>
						{confirmLabel}
					</Button>
				</>
			}
		>
			<form id="formulario-farmacia" noValidate onSubmit={submit} className="space-y-4">
				{children(errors)}
				{mutation.error && (
					<p role="alert" className="rounded-lg bg-chip-alerta px-4 py-3 text-sm font-medium text-guinda-800">
						{mutation.error.message}
					</p>
				)}
			</form>
		</Dialog>
	);
}

const numberOrNaN = (value: string) => (value.trim() === "" ? Number.NaN : Number(value));

export function MedicationDialog({ medication, onClose }: { medication: MedicationStock | null; onClose: () => void }) {
	const [code, setCode] = useState(medication?.code ?? "");
	const [name, setName] = useState(medication?.name ?? "");
	const [presentation, setPresentation] = useState(medication?.presentation ?? "");
	const [minStock, setMinStock] = useState(String(medication?.minStock ?? ""));
	// La versión es la de cuando se abrió: si otro lo cambia, el servidor lo rechaza.
	const [version] = useState(medication?.version);
	return (
		<FormDialog
			title={medication ? `Editar ${medication.name}` : "Nuevo medicamento"}
			confirmLabel="Guardar"
			schema={medicationInput}
			values={{ code, name, presentation, minStock: numberOrNaN(minStock) }}
			done="Medicamento guardado."
			send={(input) => saveMedication({ id: medication?.id, input: version ? { ...input, version } : input })}
			onClose={onClose}
		>
			{(errors) => (
				<>
					<TextField label="Código" required maxLength={30} value={code} onChange={(e) => setCode(e.target.value)} error={errors.code} data-autofocus />
					<TextField label="Nombre" required maxLength={120} value={name} onChange={(e) => setName(e.target.value)} error={errors.name} />
					<TextField label="Presentación" required maxLength={120} value={presentation} onChange={(e) => setPresentation(e.target.value)} error={errors.presentation} />
					<TextField label="Stock mínimo" required type="number" min={0} value={minStock} onChange={(e) => setMinStock(e.target.value)} error={errors.minStock} />
				</>
			)}
		</FormDialog>
	);
}

export function LotDialog({ medication, onClose }: { medication: MedicationStock; onClose: () => void }) {
	// Un identificador por apertura: reenviar no duplica el ingreso.
	const [requestId] = useState(() => crypto.randomUUID());
	const [number, setNumber] = useState("");
	const [quantity, setQuantity] = useState("");
	const [expiresOn, setExpiresOn] = useState("");
	return (
		<FormDialog
			title={`Ingresar lote de ${medication.name}`}
			confirmLabel="Registrar ingreso"
			schema={lotInput}
			values={{ requestId, number, quantity: numberOrNaN(quantity), expiresOn }}
			done="Lote registrado."
			send={(input) => addLot({ medicationId: medication.id, input })}
			onClose={onClose}
		>
			{(errors) => (
				<>
					<TextField label="Número de lote" required maxLength={40} value={number} onChange={(e) => setNumber(e.target.value)} error={errors.number} data-autofocus />
					<TextField label="Cantidad" required type="number" min={1} value={quantity} onChange={(e) => setQuantity(e.target.value)} error={errors.quantity} />
					<TextField label="Fecha de vencimiento" required type="date" value={expiresOn} onChange={(e) => setExpiresOn(e.target.value)} error={errors.expiresOn} />
				</>
			)}
		</FormDialog>
	);
}

export function WriteoffDialog({ medication, lot, onClose }: { medication: MedicationStock; lot: Lot; onClose: () => void }) {
	const [requestId] = useState(() => crypto.randomUUID());
	const [reason, setReason] = useState("");
	return (
		<FormDialog
			title={`Dar de baja el lote ${lot.number} de ${medication.name}`}
			confirmLabel="Confirmar baja"
			schema={writeoffInput}
			values={{ requestId, reason }}
			done="Lote dado de baja."
			send={(input) => writeOffLot({ lotId: lot.id, input })}
			onClose={onClose}
		>
			{(errors) => (
				<>
					<p className="text-sm text-texto-secundario">Se retiran las {lot.quantity} unidades del lote. No se puede deshacer.</p>
					<TextField label="Motivo" required maxLength={300} value={reason} onChange={(e) => setReason(e.target.value)} error={errors.reason} data-autofocus />
				</>
			)}
		</FormDialog>
	);
}
