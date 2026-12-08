/** Constancia de descanso médico para imprimir en A4, sin datos clínicos (FR-023a). */
import { formatDate, formatDateTime } from "@shared/datetime";
import { Printer } from "lucide-react";
import { useParams } from "react-router";
import { useCertificate } from "../../api/consultations";
import { useSession } from "../../api/session";
import { Button } from "../../components/Button";

export function CertificatePrintPage() {
	const { id = "" } = useParams();
	const certificate = useCertificate(id, useSession().data?.user.role);

	if (certificate.isError) {
		return (
			<p role="alert" className="mx-auto max-w-xl rounded-lg bg-chip-alerta px-4 py-3 text-guinda-800">
				{certificate.error.message}
			</p>
		);
	}
	if (!certificate.data) {
		return (
			<p role="status" className="text-center text-texto-secundario">
				Cargando constancia…
			</p>
		);
	}

	const data = certificate.data;
	const rows = [
		["Estudiante", data.student.fullName],
		["Código de estudiante", data.student.studentCode],
		["Descanso desde", formatDateTime(data.startsAt)],
		["Descanso hasta", formatDateTime(data.endsAt)],
		["Médico", `Dr(a). ${data.doctor.fullName}`],
		["Especialidad", data.doctor.specialty],
		["Colegiatura", `CMP ${data.doctor.licenseNumber}`],
		["Fecha de emisión", formatDate(data.issuedAt)],
	];

	return (
		<div className="mx-auto max-w-2xl space-y-4">
			<article id="documento" aria-labelledby="documento-titulo" className="rounded-card bg-superficie p-8 shadow-card">
				<p className="text-xs font-semibold tracking-wider text-guinda-700 uppercase">UNSCH • Dirección de Bienestar Universitario</p>
				<h1 id="documento-titulo" className="mt-1 font-serif text-2xl font-bold text-texto">
					Constancia de Descanso Médico (24 h)
				</h1>
				<p className="mt-2 font-serif text-3xl font-bold text-guinda-700">{data.code}</p>
				<dl className="mt-4 divide-y divide-texto/10 text-sm">
					{rows.map(([term, value]) => (
						<div key={term} className="flex justify-between gap-3 py-2">
							<dt className="text-texto-secundario">{term}</dt>
							<dd className="text-right font-semibold text-texto">{value}</dd>
						</div>
					))}
				</dl>
				<p className="mt-6 text-sm text-texto-secundario">Este documento no lleva firma digital certificada.</p>
			</article>
			<Button className="print:hidden" icon={<Printer className="size-4" aria-hidden="true" />} onClick={() => window.print()}>
				Imprimir
			</Button>
		</div>
	);
}
