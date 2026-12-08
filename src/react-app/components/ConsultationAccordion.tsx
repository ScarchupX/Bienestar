/** Atenciones en acordeón, de la más reciente a la más antigua (FR-027). */
import type { Consultation } from "@shared/clinical";
import { formatDate, formatTime } from "@shared/datetime";
import { ChevronDown } from "lucide-react";
import { useId, useState, type ReactNode } from "react";
import { cn } from "../lib/cn";
import { ConsultationDetail } from "./ConsultationDetail";
import { StatusChip } from "./StatusChip";

function Item({ consultation, footer }: { consultation: Consultation; footer?: ReactNode }) {
	const [open, setOpen] = useState(false);
	const panelId = useId();
	return (
		<li className="rounded-card bg-superficie shadow-card">
			<h3>
				<button
					type="button"
					aria-expanded={open}
					aria-controls={panelId}
					onClick={() => setOpen(!open)}
					className="flex w-full flex-wrap items-center justify-between gap-3 rounded-card p-4 text-left"
				>
					<span className="space-y-1">
						<span className="flex flex-wrap items-center gap-2">
							<StatusChip label={consultation.specialty} tone="brand" />
							<span className="text-xs text-texto-secundario">Cita N° {consultation.appointmentCode}</span>
							{consultation.restCertificate && <StatusChip label="Descanso médico" tone="danger" />}
							{consultation.lateRecord && <StatusChip label="Registro tardío" tone="warning" />}
						</span>
						<span className="block font-serif text-lg font-bold text-texto">Dr(a). {consultation.doctor.fullName}</span>
						<span className="block text-sm font-normal text-texto-secundario">CMP {consultation.doctor.licenseNumber}</span>
					</span>
					<span className="flex items-center gap-3 text-right">
						<span className="text-sm font-semibold text-texto">
							{formatDate(consultation.startsAt)}
							<span className="block font-normal text-texto-secundario">{formatTime(consultation.startsAt)}</span>
						</span>
						<ChevronDown className={cn("size-5 text-texto-secundario", open && "rotate-180")} aria-hidden="true" />
					</span>
				</button>
			</h3>
			<div id={panelId} hidden={!open} className="space-y-4 border-t border-texto/10 p-4">
				{open && (
					<>
						<ConsultationDetail consultation={consultation} />
						{footer}
					</>
				)}
			</div>
		</li>
	);
}

export function ConsultationAccordion({
	consultations,
	footer,
}: {
	consultations: Consultation[];
	footer?: (consultation: Consultation) => ReactNode;
}) {
	return (
		<ul className="space-y-3">
			{consultations.map((consultation) => (
				<Item key={consultation.id} consultation={consultation} footer={footer?.(consultation)} />
			))}
		</ul>
	);
}
