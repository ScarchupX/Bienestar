/** Tarjeta del paciente con sus antecedentes (FR-025, FR-027; prototipo 04-historial-clinico-recetas). */
import { NOT_RECORDED, RISK_LABELS, VACCINATION_LABELS, type Antecedents, type Patient } from "@shared/clinical";
import { formatDate } from "@shared/datetime";
import type { ReactNode } from "react";

export function PatientCard({ patient, antecedents, action }: { patient: Patient; antecedents: Antecedents; action?: ReactNode }) {
	const tiles = [
		["Grupo sanguíneo", antecedents.bloodType, null],
		["Alergias", antecedents.allergies, null],
		["Riesgo clínico", antecedents.clinicalRisk && RISK_LABELS[antecedents.clinicalRisk], antecedents.riskNote],
		["Vacunación", antecedents.vaccination && VACCINATION_LABELS[antecedents.vaccination], antecedents.vaccinationNote],
	];
	return (
		<section aria-label="Datos del paciente" className="space-y-4 rounded-card border-t-4 border-guinda-700 bg-superficie p-5 shadow-card">
			<div className="flex flex-wrap items-center gap-4">
				<span className="flex size-16 items-center justify-center rounded-lg bg-chip-rosa font-serif text-xl font-bold text-guinda-700" aria-hidden="true">
					{patient.initials}
				</span>
				<div className="min-w-0 flex-1">
					<p className="w-fit rounded-md bg-guinda-700 px-2 py-0.5 text-xs font-bold text-blanco">{patient.recordNumber}</p>
					<p className="mt-1 font-serif text-xl font-bold break-words text-texto">{patient.fullName}</p>
					<p className="text-sm text-texto-secundario">
						{patient.school} · Código {patient.studentCode}
					</p>
				</div>
				{action}
			</div>
			<dl className="grid grid-cols-2 gap-3 lg:grid-cols-4">
				{tiles.map(([term, value, note]) => (
					<div key={term} className="rounded-lg bg-superficie-sutil p-3">
						<dt className="text-xs font-semibold text-texto-secundario uppercase">{term}</dt>
						<dd className="font-semibold break-words text-texto">{value ?? NOT_RECORDED}</dd>
						{note && <dd className="text-xs break-words text-texto-secundario">{note}</dd>}
					</div>
				))}
			</dl>
			{antecedents.updatedAt !== null && (
				<p className="text-xs text-texto-secundario">
					Actualizado por {antecedents.updatedByName} el {formatDate(antecedents.updatedAt)}
				</p>
			)}
		</section>
	);
}
