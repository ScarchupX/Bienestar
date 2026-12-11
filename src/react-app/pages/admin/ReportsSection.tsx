/** "Reportes": citas, inasistencias y sanciones, y consumo, con CSV e impresión (CU-16; FR-022 a FR-025). */
import { APPOINTMENT_STATUSES, APPOINTMENT_STATUS_LABELS } from "@shared/appointments";
import { utcToLimaParts } from "@shared/datetime";
import { REPORT_KINDS, REPORT_TITLES, type ReportKind } from "@shared/reports";
import { fieldErrors } from "@shared/schemas/common";
import { appointmentReportQuery } from "@shared/schemas/dbu";
import { BarChart3, Download, Printer } from "lucide-react";
import { useState } from "react";
import { Link } from "react-router";
import { reportCsvUrl, useReport } from "../../api/reports";
import { useScheduleCatalogs } from "../../api/schedules";
import { DataTable } from "../../components/DataTable";
import { EmptyState } from "../../components/EmptyState";
import { Pagination } from "../../components/Pagination";
import { ReportSummary } from "../../components/ReportSummary";
import { SelectField } from "../../components/SelectField";
import { TextField } from "../../components/TextField";
import { reportContent } from "../../lib/report-content";

const PAGE_SIZE = 10;
const LINK = "inline-flex items-center gap-2 font-semibold text-guinda-700 underline";

function currentMonth() {
	const { date } = utcToLimaParts(Date.now());
	const [year, month] = date.split("-").map(Number);
	return { from: `${date.slice(0, 7)}-01`, to: new Date(Date.UTC(year!, month!, 0)).toISOString().slice(0, 10) };
}

export function ReportsSection() {
	const [kind, setKind] = useState<ReportKind>("appointments");
	const [period, setPeriod] = useState(currentMonth);
	const [filters, setFilters] = useState({ specialtyId: "", doctorId: "", status: "" });
	const [page, setPage] = useState(1);
	const catalogs = useScheduleCatalogs();

	const applied = Object.entries(kind === "appointments" ? filters : {}).filter(([, value]) => value !== "");
	const query = { ...period, ...Object.fromEntries(applied) };
	const parsed = appointmentReportQuery.safeParse(query);
	const errors: Record<string, string | undefined> = parsed.success ? {} : fieldErrors(parsed.error);
	const search = new URLSearchParams(query).toString();
	const report = useReport(kind, search, parsed.success);
	const content = parsed.success && report.data ? reportContent(kind, report.data) : null;

	const doctors = catalogs.data?.doctors ?? [];
	const specialties = [...new Map(doctors.map((doctor) => [doctor.specialty.id, doctor.specialty.name]))];
	const empty = content && content.rows.length === 0 && content.totals.every(([, value]) => value === 0);
	const totalPages = Math.ceil((content?.rows.length ?? 0) / PAGE_SIZE);

	const changeFilter = (name: keyof typeof filters, value: string) => {
		setFilters({ ...filters, [name]: value });
		setPage(1);
	};
	const changePeriod = (name: keyof typeof period, value: string) => {
		setPeriod({ ...period, [name]: value });
		setPage(1);
	};

	return (
		<section id="reportes" aria-labelledby="reportes-titulo" className="scroll-mt-24 space-y-5 rounded-card bg-superficie p-5 shadow-card sm:p-6">
			<div className="flex gap-3">
				<BarChart3 className="mt-1 size-6 shrink-0 text-guinda-700" aria-hidden="true" />
				<div>
					<h1 id="reportes-titulo" className="font-serif text-2xl font-bold text-texto">
						Reportes
					</h1>
					<p className="mt-1 text-sm text-texto-secundario">Por periodo de hasta un año, sin datos clínicos.</p>
				</div>
			</div>
			<div className="grid items-start gap-3 sm:grid-cols-2 lg:grid-cols-3">
				<SelectField
					label="Reporte"
					value={kind}
					onChange={(event) => {
						setKind(event.target.value as ReportKind);
						setPage(1);
					}}
				>
					{REPORT_KINDS.map((value) => (
						<option key={value} value={value}>
							{REPORT_TITLES[value]}
						</option>
					))}
				</SelectField>
				<TextField
					label="Desde"
					type="date"
					required
					value={period.from}
					onChange={(event) => changePeriod("from", event.target.value)}
					error={errors.from}
				/>
				<TextField
					label="Hasta"
					type="date"
					required
					value={period.to}
					onChange={(event) => changePeriod("to", event.target.value)}
					error={errors.to}
				/>
				{kind === "appointments" && (
					<>
						<SelectField label="Especialidad" value={filters.specialtyId} onChange={(e) => changeFilter("specialtyId", e.target.value)}>
							<option value="">Todas</option>
							{specialties.map(([id, name]) => (
								<option key={id} value={id}>
									{name}
								</option>
							))}
						</SelectField>
						<SelectField label="Médico" value={filters.doctorId} onChange={(e) => changeFilter("doctorId", e.target.value)}>
							<option value="">Todos</option>
							{doctors.map((doctor) => (
								<option key={doctor.id} value={doctor.id}>
									{doctor.fullName}
								</option>
							))}
						</SelectField>
						<SelectField label="Estado" value={filters.status} onChange={(e) => changeFilter("status", e.target.value)}>
							<option value="">Todos</option>
							{APPOINTMENT_STATUSES.map((status) => (
								<option key={status} value={status}>
									{APPOINTMENT_STATUS_LABELS[status]}
								</option>
							))}
						</SelectField>
					</>
				)}
			</div>
			{report.isError && (
				<p role="alert" className="text-rojo-600">
					{report.error.message}
				</p>
			)}
			{parsed.success && report.isPending && (
				<p role="status" className="py-6 text-center text-texto-secundario">
					Generando reporte…
				</p>
			)}
			{parsed.success && (
				<div className="flex flex-wrap gap-4">
					<a href={reportCsvUrl(kind, search)} className={LINK}>
						<Download className="size-4" aria-hidden="true" />
						Exportar CSV
					</a>
					<Link to={`/imprimir/reporte/${kind}?${search}`} className={LINK}>
						<Printer className="size-4" aria-hidden="true" />
						Versión imprimible
					</Link>
				</div>
			)}
			{content && (
				<>
					<ReportSummary content={content} />
					{empty && <EmptyState title="No hay datos en este periodo" />}
					{content.rows.length > 0 && (
						<>
							<DataTable
								caption={REPORT_TITLES[kind]}
								columns={content.headers.map((header, index) => ({
									key: header,
									header,
									render: (row: (string | number)[]) => row[index],
								}))}
								rows={content.rows.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE)}
								rowKey={(row) => row.join("|")}
							/>
							<Pagination page={page} pageSize={PAGE_SIZE} total={content.rows.length} totalPages={totalPages} onPageChange={setPage} />
						</>
					)}
				</>
			)}
		</section>
	);
}
