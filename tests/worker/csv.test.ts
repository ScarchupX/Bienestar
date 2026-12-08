import { toCsv } from "@shared/csv";
import { describe, expect, it } from "vitest";

describe("toCsv", () => {
	it("empieza con un solo BOM y separa filas y celdas", () => {
		const csv = toCsv([["Código", "Cantidad"], ["MED-1", 3], [], ["x", null]]);
		expect(csv).toBe("\uFEFFCódigo,Cantidad\r\nMED-1,3\r\n\r\nx,\r\n");
		expect(csv.split("\uFEFF")).toHaveLength(2);
	});

	it("entrecomilla comas, comillas y saltos de línea", () => {
		expect(toCsv([['a,b', 'dice "hola"', "dos\nlíneas"]])).toBe('\uFEFF"a,b","dice ""hola""","dos\nlíneas"\r\n');
	});

	it("neutraliza textos que una hoja de cálculo ejecutaría, sin alterar los números", () => {
		expect(toCsv([["=1+1", "+51", "-x", "@a", "\tb"]])).toBe("\uFEFF'=1+1,'+51,'-x,'@a,'\tb\r\n");
		expect(toCsv([[-5, 0]])).toBe("\uFEFF-5,0\r\n");
		expect(toCsv([["\r=1"]])).toBe('\uFEFF"\'\r=1"\r\n');
	});
});
