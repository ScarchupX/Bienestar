/** Expediente Clínico & Farmacología del estudiante (CU-13, CU-17; FR-030, FR-031). */
import { useState } from "react";
import { useNavigate } from "react-router";
import { useMyPrescriptions, useMyRecord } from "../api/clinical";
import { ConsultationAccordion } from "../components/ConsultationAccordion";
import { EmptyState } from "../components/EmptyState";
import { Pagination } from "../components/Pagination";
import { PatientCard } from "../components/PatientCard";
import { PrescriptionCard } from "../components/PrescriptionCard";
import { Tabs } from "../components/Tabs";

type Tab = "consultations" | "prescriptions";

const PATHS: Record<Tab, string> = { consultations: "/historial", prescriptions: "/recetas" };

const card = "rounded-card bg-superficie shadow-card";

export function ClinicalRecordPage({ tab }: { tab: Tab }) {
	const [page, setPage] = useState(1);
	const navigate = useNavigate();
	const record = useMyRecord(page);
	const prescriptions = useMyPrescriptions(tab === "prescriptions");
	const data = record.data;
	const error = record.error ?? prescriptions.error;

	return (
		<div className="mx-auto max-w-6xl space-y-5">
			<header>
				<p className="text-xs font-semibold tracking-wider text-guinda-700 uppercase">
					Dirección de Bienestar Universitario • Área de Salud
				</p>
				<h1 className="font-serif text-3xl font-bold text-guinda-700">Expediente Clínico & Farmacología</h1>
				<p className="mt-1 text-sm text-texto-secundario">Tus atenciones, diagnósticos CIE-10 y recetas.</p>
			</header>

			{error && (
				<p role="alert" className="rounded-lg bg-chip-alerta px-4 py-3 text-sm text-guinda-800">
					{error.message}
				</p>
			)}
			{record.isPending && (
				<p role="status" className="text-sm text-texto-secundario">
					Cargando tu expediente…
				</p>
			)}

			{data && (
				<>
					<PatientCard patient={data.patient} antecedents={data.antecedents} />
					<Tabs
						label="Secciones del expediente"
						tone="brand"
						value={tab}
						onChange={(key) => void navigate(PATHS[key])}
						items={[
							{ key: "consultations", label: `Historial de Consultas (${data.counts.consultations})` },
							{ key: "prescriptions", label: `Recetas y Farmacia (${data.counts.prescriptions})` },
						]}
					>
						{tab === "consultations" ? (
							data.counts.consultations === 0 ? (
								<div className={card}>
									<EmptyState title="Todavía no tienes atenciones registradas" />
								</div>
							) : (
								<>
									<ConsultationAccordion consultations={data.consultations} />
									<Pagination {...data.meta} onPageChange={setPage} noun="atenciones" />
								</>
							)
						) : prescriptions.data?.items.length === 0 ? (
							<div className={card}>
								<EmptyState title="Todavía no tienes recetas" />
							</div>
						) : (
							<ul className="space-y-3">
								{prescriptions.data?.items.map((item) => (
									<li key={item.id} className={`${card} p-4`}>
										<p className="mb-2 text-sm text-texto-secundario">
											Dr(a). {item.doctor.fullName} · {item.doctor.specialty}
										</p>
										<PrescriptionCard prescription={item} />
									</li>
								))}
							</ul>
						)}
					</Tabs>
				</>
			)}
		</div>
	);
}
