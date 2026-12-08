/** Reporte para imprimir en A4, con periodo, filtros, fecha y autor (FR-024). */
import { APPOINTMENT_STATUS_LABELS, type AppointmentStatus } from "@shared/appointments";
import { formatDateTime } from "@shared/datetime";
import { REPORT_KINDS, REPORT_TITLES, type ReportKind } from "@shared/reports";
import { Printer } from "lucide-react";
import { useState } from "react";
import { useParams, useSearchParams } from "react-router";
import { useReport } from "../../api/reports";
import { useScheduleCatalogs } from "../../api/schedules";
import { useSession } from "../../api/session";
import { Button } from "../../components/Button";
import { ReportSummary } from "../../components/ReportSummary";
import { reportContent } from "../../lib/report-content";
import { NotFoundPage } from "../NotFoundPage";

const day = (date: string) => date.split("-").reverse().join("/");

export function ReportPrintPage() {
	const { kind } = useParams();
	return REPORT_KINDS.includes(kind as ReportKind) ? <PrintableReport kind={kind as ReportKind} /> : <NotFoundPage />;
}

function PrintableReport({ kind }: { kind: ReportKind }) {
	const [params] = useSearchParams();
	const [generatedAt] = useState(() => Date.now());
	const report = useReport(kind, params.toString(), true);
	const doctors = useScheduleCatalogs().data?.doctors ?? [];
	const user = useSession().data?.user;

	if (report.isError) {
		return (
			<p role="alert" className="mx-auto max-w-xl rounded-lg bg-chip-alerta px-4 py-3 text-guinda-800">
				{report.error.message}
			</p>
		);
	}
	if (!report.data) {
		return (
			<p role="status" className="text-center text-texto-secundario">
				Cargando reporte…
			</p>
		);
	}

	const content = reportContent(kind, report.data);
	const specialtyId = params.get("specialtyId");
	const doctorId = params.get("doctorId");
	const status = params.get("status") as AppointmentStatus | null;
	const filters = [
		specialtyId && `Especialidad: ${doctors.find((d) => d.specialty.id === specialtyId)?.specialty.name ?? specialtyId}`,
		doctorId && `Médico: ${doctors.find((d) => d.id === doctorId)?.fullName ?? doctorId}`,
		status && `Estado: ${APPOINTMENT_STATUS_LABELS[status]}`,
	].filter(Boolean);

	return (
		<div className="mx-auto max-w-4xl space-y-4">
			<article id="documento" aria-labelledby="documento-titulo" className="space-y-4 rounded-card bg-superficie p-8 shadow-card print:p-0">
				<header>
					<p className="text-xs font-semibold tracking-wider text-guinda-700 uppercase">UNSCH • Dirección de Bienestar Universitario</p>
					<h1 id="documento-titulo" className="mt-1 font-serif text-2xl font-bold text-texto">
						{REPORT_TITLES[kind]}
					</h1>
					<p className="mt-2 text-sm text-texto">
						Periodo: {day(params.get("from") ?? "")} al {day(params.get("to") ?? "")}
					</p>
					<p className="text-sm text-texto">Filtros: {filters.length > 0 ? filters.join(" · ") : "ninguno"}</p>
					{user && (
						<p className="text-sm text-texto-secundario">
							Generado el {formatDateTime(generatedAt)} por {user.firstNames} {user.lastNames}
						</p>
					)}
				</header>
				<ReportSummary content={content} />
				{content.rows.length === 0 ? (
					<p className="text-sm text-texto">No hay datos en este periodo.</p>
				) : (
					<table className="w-full text-left text-xs [overflow-wrap:anywhere] sm:text-sm print:text-[10px] print:leading-tight">
						<caption className="sr-only">Detalle</caption>
						<thead>
							<tr className="border-b border-texto/30">
								{content.headers.map((header) => (
									<th key={header} scope="col" className="py-1.5 pr-2">
										{header}
									</th>
								))}
							</tr>
						</thead>
						<tbody>
							{content.rows.map((row, index) => (
								<tr key={index} className="border-b border-texto/10 align-top print:break-inside-avoid">
									{row.map((value, column) => (
										<td key={column} className="py-1 pr-2">
											{value}
										</td>
									))}
								</tr>
							))}
						</tbody>
					</table>
				)}
			</article>
			<Button className="print:hidden" icon={<Printer className="size-4" aria-hidden="true" />} onClick={() => window.print()}>
				Imprimir
			</Button>
		</div>
	);
}
