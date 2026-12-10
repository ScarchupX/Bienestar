/** CSV para hojas de cálculo: UTF-8 con BOM y sin ejecutar fórmulas (research R9). */

export type CsvCell = string | number | null;

function cell(value: CsvCell): string {
	if (value === null) return "";
	// Solo el texto puede ser una fórmula; un número negativo se deja como número.
	const text = typeof value === "string" && /^[=+\-@\t\r]/.test(value) ? `'${value}` : String(value);
	return /[",\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
}

export function toCsv(rows: readonly (readonly CsvCell[])[]): string {
	return `\uFEFF${rows.map((row) => `${row.map(cell).join(",")}\r\n`).join("")}`;
}
