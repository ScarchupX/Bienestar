/** Historial de un paciente visto por el médico; lo usan la página y el panel de la ficha. */
import type { ClinicalRecord, Consultation } from "@shared/clinical";
import { useState, type ReactNode } from "react";
import { usePatientRecord } from "../api/patients";
import { ConsultationAccordion } from "./ConsultationAccordion";
import { EmptyState } from "./EmptyState";
import { Pagination } from "./Pagination";
import { PatientCard } from "./PatientCard";

export function PatientRecordView({
	studentId,
	cardAction,
	consultationFooter,
}: {
	studentId: string;
	cardAction?: (record: ClinicalRecord) => ReactNode;
	consultationFooter?: (consultation: Consultation) => ReactNode;
}) {
	const [page, setPage] = useState(1);
	const record = usePatientRecord(studentId, page);
	const data = record.data;

	if (record.isError) {
		return (
			<p role="alert" className="rounded-lg bg-chip-alerta px-4 py-3 text-sm text-guinda-800">
				{record.error.message}
			</p>
		);
	}
	if (!data) {
		return (
			<p role="status" className="text-sm text-texto-secundario">
				Cargando historial…
			</p>
		);
	}
	return (
		<div className="space-y-4">
			<PatientCard patient={data.patient} antecedents={data.antecedents} action={cardAction?.(data)} />
			<h2 className="font-serif text-xl font-bold text-guinda-700">Atenciones Médicas Realizadas</h2>
			{data.counts.consultations === 0 ? (
				<div className="rounded-card bg-superficie shadow-card">
					<EmptyState title="Todavía no tiene atenciones registradas" />
				</div>
			) : (
				<>
					<ConsultationAccordion consultations={data.consultations} footer={consultationFooter} />
					<Pagination {...data.meta} onPageChange={setPage} noun="atenciones" />
				</>
			)}
		</div>
	);
}
