/** Totales y gráficos de un reporte. */
import type { ReportContent } from "../lib/report-content";
import { BarChart } from "./BarChart";

export function ReportSummary({ content }: { content: ReportContent }) {
	return (
		<>
			<dl className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4">
				{content.totals.map(([label, value]) => (
					<div key={label} className="rounded-lg bg-superficie-sutil p-3">
						<dt className="text-xs font-semibold text-texto-secundario">{label}</dt>
						<dd className="font-serif text-xl font-bold text-texto">{value}</dd>
					</div>
				))}
			</dl>
			<div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">
				{content.charts
					.filter((chart) => chart.items.length > 0)
					.map((chart) => (
						<BarChart key={chart.title} {...chart} />
					))}
			</div>
		</>
	);
}
