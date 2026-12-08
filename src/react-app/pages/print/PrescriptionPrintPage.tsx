/** Receta digital para imprimir en A4 (FR-022b, FR-023). */
import { PRESCRIPTION_KIND_LABELS } from "@shared/clinical";
import { formatDate } from "@shared/datetime";
import { Printer } from "lucide-react";
import { useParams } from "react-router";
import { usePrescription } from "../../api/clinical";
import { useSession } from "../../api/session";
import { Button } from "../../components/Button";

export function PrescriptionPrintPage() {
	const { id = "" } = useParams();
	const prescription = usePrescription(id, useSession().data?.user.role);

	if (prescription.isError) {
		return (
			<p role="alert" className="mx-auto max-w-xl rounded-lg bg-chip-alerta px-4 py-3 text-guinda-800">
				{prescription.error.message}
			</p>
		);
	}
	if (!prescription.data) {
		return (
			<p role="status" className="text-center text-texto-secundario">
				Cargando receta…
			</p>
		);
	}

	const data = prescription.data;
	const rows = [
		["Fecha de emisión", formatDate(data.issuedAt)],
		["Estudiante", data.student.fullName],
		["Código de estudiante", data.student.studentCode],
		["N° de historia", data.recordNumber],
		["Código de cita", data.appointmentCode],
		["Médico", `Dr(a). ${data.doctor.fullName}`],
		["Especialidad", data.doctor.specialty],
		["Colegiatura", `CMP ${data.doctor.licenseNumber}`],
		["Diagnóstico principal", `${data.primaryDiagnosis.code} - ${data.primaryDiagnosis.description}`],
	];

	return (
		<div className="mx-auto max-w-3xl space-y-4">
			<article id="documento" aria-labelledby="documento-titulo" className="rounded-card bg-superficie p-8 shadow-card print:p-0">
				<p className="text-xs font-semibold tracking-wider text-guinda-700 uppercase">UNSCH • Dirección de Bienestar Universitario</p>
				<h1 id="documento-titulo" className="mt-1 font-serif text-2xl font-bold text-texto">
					{PRESCRIPTION_KIND_LABELS[data.kind]} Médica
				</h1>
				<p className="mt-2 font-serif text-3xl font-bold text-guinda-700">{data.code}</p>
				{data.annulment && (
					<div className="mt-3 rounded-lg border-2 border-rojo-600 px-3 py-2 text-rojo-600">
						<p className="text-xl font-bold">ANULADA – NO VÁLIDA</p>
						<p className="text-sm">
							Anulada el {formatDate(data.annulment.at)}: {data.annulment.reason}
						</p>
					</div>
				)}
				<dl className="mt-4 divide-y divide-texto/10 text-sm print:grid print:grid-cols-2 print:gap-x-6 print:text-xs">
					{rows.map(([term, value]) => (
						<div key={term} className="flex justify-between gap-3 py-1.5 print:py-0.5">
							<dt className="text-texto-secundario">{term}</dt>
							<dd className="text-right font-semibold text-texto">{value}</dd>
						</div>
					))}
				</dl>
				<table className="mt-4 w-full text-left text-sm [overflow-wrap:anywhere] print:text-[10px] print:leading-tight">
					<caption className="sr-only">Medicamentos recetados</caption>
					<thead>
						<tr className="border-b border-texto/30">
							{["Medicamento", "Dosis", "Frecuencia", "Duración", "Cantidad"].map((title) => (
								<th key={title} scope="col" className="py-1.5 pr-2">
									{title}
								</th>
							))}
						</tr>
					</thead>
					<tbody>
						{data.items.map((item) => (
							<tr key={item.medicationId} className="border-b border-texto/10 align-top print:break-inside-avoid">
								<td className="py-1.5 pr-2 print:py-0.5">
									{item.name} ({item.presentation})
								</td>
								<td className="pr-2">{item.dose}</td>
								<td className="pr-2">{item.frequency}</td>
								<td className="pr-2">{item.duration}</td>
								<td>{item.quantity}</td>
							</tr>
						))}
					</tbody>
				</table>
				<p className="mt-6 text-sm text-texto-secundario print:mt-3">Este documento no lleva firma digital certificada.</p>
			</article>
			<Button className="print:hidden" icon={<Printer className="size-4" aria-hidden="true" />} onClick={() => window.print()}>
				Imprimir
			</Button>
		</div>
	);
}
