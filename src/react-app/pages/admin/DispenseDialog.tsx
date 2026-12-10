/** Entrega de una receta: se abre con su código y el del estudiante, sin diagnóstico (FR-019, FR-026). */
import { DISPENSE_STATUS_LABELS } from "@shared/clinical";
import { formatDate } from "@shared/datetime";
import type { DispensablePrescription } from "@shared/pharmacy";
import { fieldErrors } from "@shared/schemas/common";
import { dispenseInput, prescriptionLookupInput } from "@shared/schemas/dbu";
import { useState, type FormEvent } from "react";
import { ApiError } from "../../api/client";
import { dispensePrescription, lookupPrescription, usePharmacyMutation } from "../../api/pharmacy";
import { Button } from "../../components/Button";
import { Dialog } from "../../components/Dialog";
import { StatusChip } from "../../components/StatusChip";
import { TextField } from "../../components/TextField";
import { useToast } from "../../components/Toast";
import { DISPENSE_TONES } from "../../lib/dispense-tones";

export function DispenseDialog({ onClose }: { onClose: () => void }) {
	const [code, setCode] = useState("");
	const [studentCode, setStudentCode] = useState("");
	const [errors, setErrors] = useState<Record<string, string | undefined>>({});
	const [prescription, setPrescription] = useState<DispensablePrescription | null>(null);
	const [quantities, setQuantities] = useState<Record<number, string>>({});
	// Un identificador por entrega: reenviar la misma no descuenta dos veces.
	const [requestId, setRequestId] = useState(() => crypto.randomUUID());
	const lookup = usePharmacyMutation(lookupPrescription);
	const delivery = usePharmacyMutation(dispensePrescription);
	const toast = useToast();

	const failure = lookup.error ?? delivery.error;
	const serverFields = delivery.error instanceof ApiError ? delivery.error.fields : {};
	const open = prescription && !prescription.annulled && prescription.dispenseStatus !== "complete";

	/** Otro código descarta la receta que se estaba viendo. */
	function changeKey(set: (value: string) => void, value: string) {
		set(value);
		setPrescription(null);
		setQuantities({});
		setRequestId(crypto.randomUUID());
		lookup.reset();
		delivery.reset();
	}

	function openPrescription(event: FormEvent<HTMLFormElement>) {
		event.preventDefault();
		const parsed = prescriptionLookupInput.safeParse({ code, studentCode });
		setErrors(parsed.success ? {} : fieldErrors(parsed.error));
		if (!parsed.success) return;
		delivery.reset();
		lookup.mutate(parsed.data, { onSuccess: setPrescription });
	}

	function deliver(event: FormEvent<HTMLFormElement>) {
		event.preventDefault();
		if (!prescription || delivery.isPending) return;
		const items = prescription.items
			.filter((item) => (quantities[item.position] ?? "").trim() !== "")
			.map((item) => ({ position: item.position, quantity: Number(quantities[item.position]) }));
		const parsed = dispenseInput.safeParse({ code, studentCode, requestId, items });
		if (!parsed.success) {
			const found = Object.entries(fieldErrors(parsed.error)).map(([key, message]) => {
				const index = /^items\.(\d+)/.exec(key)?.[1];
				return [index ? `items.${items[Number(index)]!.position}` : key, message];
			});
			setErrors(Object.fromEntries(found));
			return;
		}
		setErrors({});
		delivery.mutate(
			{ id: prescription.id, input: parsed.data },
			{
				onSuccess: (updated) => {
					setPrescription(updated);
					setQuantities({});
					setRequestId(crypto.randomUUID());
					toast.show("Entrega registrada.");
				},
			},
		);
	}

	return (
		<Dialog
			open
			size="lg"
			title="Dispensar receta"
			onClose={onClose}
			footer={
				<>
					<Button variant="secondary" onClick={onClose}>
						Cerrar
					</Button>
					{open && (
						<Button type="submit" form="formulario-entrega" loading={delivery.isPending}>
							Registrar entrega
						</Button>
					)}
				</>
			}
		>
			<div className="space-y-4">
				<form noValidate onSubmit={openPrescription} className="grid items-start gap-3 sm:grid-cols-2">
					<TextField
						label="Código de receta"
						required
						maxLength={20}
						value={code}
						onChange={(event) => changeKey(setCode, event.target.value)}
						error={errors.code}
						data-autofocus
					/>
					<TextField
						label="Código de estudiante"
						required
						inputMode="numeric"
						value={studentCode}
						onChange={(event) => changeKey(setStudentCode, event.target.value)}
						error={errors.studentCode}
					/>
					<Button type="submit" variant="secondary" loading={lookup.isPending} className="sm:col-span-2 sm:justify-self-start">
						Abrir receta
					</Button>
				</form>

				{prescription && (
					<form id="formulario-entrega" noValidate onSubmit={deliver} className="space-y-3 border-t border-texto/10 pt-4">
						<p className="flex flex-wrap items-center gap-2 text-sm text-texto">
							<strong>{prescription.code}</strong>
							<span>{formatDate(prescription.issuedAt)}</span>
							{prescription.annulled ? (
								<StatusChip label="ANULADA" tone="danger" />
							) : (
								<StatusChip
									label={DISPENSE_STATUS_LABELS[prescription.dispenseStatus]}
									tone={DISPENSE_TONES[prescription.dispenseStatus]}
								/>
							)}
						</p>
						<p className="text-sm text-texto-secundario">
							{prescription.student.fullName} ({prescription.student.studentCode}) · Médico: {prescription.doctor.fullName},
							CMP {prescription.doctor.licenseNumber}
						</p>
						<ul className="space-y-3">
							{prescription.items.map((item) => (
								<li key={item.position} className="rounded-lg bg-superficie-sutil p-3">
									<p className="font-semibold text-texto">{item.name}</p>
									<p className="text-sm text-texto-secundario">{item.presentation}</p>
									<p className="text-sm text-texto">
										Recetado: {item.prescribed} · Entregado: {item.delivered} · Pendiente: {item.pending} · Disponible:{" "}
										{item.available}
									</p>
									{open && item.pending > 0 && (
										<TextField
											label={`Entregar de ${item.name}`}
											type="number"
											min={1}
											max={Math.min(item.pending, item.available)}
											className="mt-2 max-w-xs"
											value={quantities[item.position] ?? ""}
											onChange={(event) => {
												setQuantities({ ...quantities, [item.position]: event.target.value });
												delivery.reset();
											}}
											error={errors[`items.${item.position}`] ?? serverFields[`items.${item.position}`]}
										/>
									)}
								</li>
							))}
						</ul>
						{prescription.annulled && <p className="text-sm text-guinda-800">La receta está anulada: no se entrega.</p>}
					</form>
				)}

				{(failure || errors.items) && (
					<p role="alert" className="rounded-lg bg-chip-alerta px-4 py-3 text-sm font-medium text-guinda-800">
						{failure?.message ?? errors.items}
					</p>
				)}
			</div>
		</Dialog>
	);
}
