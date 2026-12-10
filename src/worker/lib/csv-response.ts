/** Descarga de un CSV generado con `toCsv` (FR-020, FR-024). */
export function csvResponse({ filename, body }: { filename: string; body: string }): Response {
	return new Response(body, {
		headers: {
			"Content-Type": "text/csv; charset=utf-8",
			"Content-Disposition": `attachment; filename="${filename}"`,
		},
	});
}
