/** Una receta con sus ítems, anulación y enlace de impresión (FR-022b, FR-023). */
import { DISPENSE_STATUS_LABELS, PRESCRIPTION_KIND_LABELS, type Prescription } from "@shared/clinical";
import { formatDate } from "@shared/datetime";
import { Printer } from "lucide-react";
import { Link } from "react-router";
import { DISPENSE_TONES } from "../lib/dispense-tones";
import { Button } from "./Button";
import { StatusChip } from "./StatusChip";

export function PrescriptionCard({ prescription, onAnnul }: { prescription: Prescription; onAnnul?: (prescription: Prescription) => void }) {
	const { annulment, code } = prescription;
	return (
		<article aria-label={`Receta ${code}`} className="space-y-2 rounded-lg p-3 ring-1 ring-texto/15">
			<div className="flex flex-wrap items-center gap-2">
				<h4 className="font-serif font-bold text-texto">
					{PRESCRIPTION_KIND_LABELS[prescription.kind]} {code}
				</h4>
				<span className="text-sm text-texto-secundario">{formatDate(prescription.issuedAt)}</span>
				{annulment ? (
					<StatusChip label="ANULADA" tone="danger" />
				) : (
					<StatusChip label={DISPENSE_STATUS_LABELS[prescription.dispenseStatus]} tone={DISPENSE_TONES[prescription.dispenseStatus]} />
				)}
			</div>
			{annulment && (
				<p className="text-sm text-guinda-800">
					Anulada el {formatDate(annulment.at)}: {annulment.reason}
				</p>
			)}
			<ul className="list-disc space-y-1 pl-5 text-sm text-texto">
				{prescription.items.map((item) => (
					<li key={item.medicationId}>
						<strong>{item.name}</strong> ({item.presentation}): {item.dose}, {item.frequency}, {item.duration}. Cantidad:{" "}
						{item.quantity}
					</li>
				))}
			</ul>
			<div className="flex flex-wrap items-center gap-3">
				<Link to={`/imprimir/receta/${prescription.id}`} className="inline-flex items-center gap-2 font-semibold text-guinda-700 underline">
					<Printer className="size-4" aria-hidden="true" />
					Imprimir receta {code}
				</Link>
				{onAnnul && prescription.canAnnul && (
					<Button variant="ghost" aria-label={`Anular receta ${code}`} onClick={() => onAnnul(prescription)}>
						Anular
					</Button>
				)}
			</div>
		</article>
	);
}
