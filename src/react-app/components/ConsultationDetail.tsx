/** Contenido de una consulta guardada, de solo lectura (FR-019). */
import { bmi, DIAGNOSIS_TYPE_LABELS, VITAL_FIELDS, type Consultation, type Prescription, type VitalKey } from "@shared/clinical";
import { formatDateTime } from "@shared/datetime";
import type { ReactNode } from "react";
import { Link } from "react-router";
import { PrescriptionCard } from "./PrescriptionCard";

function Block({ title, children }: { title: string; children: ReactNode }) {
	return (
		<section className="space-y-1">
			<h3 className="font-serif font-bold text-texto">{title}</h3>
			{children}
		</section>
	);
}

const Text = ({ children }: { children: ReactNode }) => <p className="text-sm whitespace-pre-line text-texto">{children}</p>;

export function ConsultationDetail({ consultation, onAnnul }: { consultation: Consultation; onAnnul?: (prescription: Prescription) => void }) {
	const { vitals } = consultation;
	const index = bmi(vitals?.weight, vitals?.height);
	return (
		<div className="space-y-4">
			{vitals && (
				<Block title="Constantes vitales">
					<ul className="flex flex-wrap gap-x-4 text-sm text-texto">
						{(Object.keys(VITAL_FIELDS) as VitalKey[])
							.filter((key) => vitals[key] != null)
							.map((key) => (
								<li key={key}>
									{VITAL_FIELDS[key].label}: {vitals[key]} {VITAL_FIELDS[key].unit}
								</li>
							))}
						{index !== null && <li>Índice de masa corporal: {index}</li>}
					</ul>
				</Block>
			)}
			<Block title="Motivo de consulta y síntomas">
				<Text>{consultation.symptoms}</Text>
			</Block>
			{consultation.physicalExam && (
				<Block title="Examen físico">
					<Text>{consultation.physicalExam}</Text>
				</Block>
			)}
			<Block title="Diagnóstico (CIE-10)">
				{consultation.diagnoses.map((item) => (
					<Text key={item.rank}>
						{`${item.code} - ${item.description} (${DIAGNOSIS_TYPE_LABELS[item.type]}${item.rank === "secondary" ? ", secundario" : ""})`}
					</Text>
				))}
			</Block>
			{(consultation.instructions || consultation.treatmentDays) && (
				<Block title="Tratamiento">
					{consultation.instructions && <Text>{consultation.instructions}</Text>}
					{consultation.treatmentDays && <Text>Duración: {consultation.treatmentDays} días</Text>}
				</Block>
			)}
			<Block title="Observaciones y recomendaciones">
				<Text>{consultation.observations}</Text>
			</Block>
			{consultation.prescriptions.length > 0 && (
				<Block title="Recetas">
					<div className="space-y-2">
						{consultation.prescriptions.map((prescription) => (
							<PrescriptionCard key={prescription.id} prescription={prescription} onAnnul={onAnnul} />
						))}
					</div>
				</Block>
			)}
			{consultation.restCertificate && (
				<Block title="Descanso médico">
					<Link to={`/imprimir/descanso/${consultation.restCertificate.id}`} className="font-semibold text-guinda-700 underline">
						Ver constancia {consultation.restCertificate.code}
					</Link>
				</Block>
			)}
			{consultation.addenda.length > 0 && (
				<Block title="Adendas">
					<ul className="space-y-2">
						{consultation.addenda.map((addendum) => (
							<li key={addendum.id} className="text-sm text-texto">
								<p className="whitespace-pre-line">{addendum.text}</p>
								<p className="text-xs text-texto-secundario">
									{addendum.authorName} · {formatDateTime(addendum.createdAt)}
								</p>
							</li>
						))}
					</ul>
				</Block>
			)}
		</div>
	);
}
