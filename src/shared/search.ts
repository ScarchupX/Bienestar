/** Texto de búsqueda de un usuario: apellidos y nombres en minúsculas y sin tildes (FR-028, R12). */
export function searchTextOf(firstNames: string, lastNames: string): string {
	return `${lastNames} ${firstNames}`
		.normalize("NFD")
		.replace(/\p{Diacritic}/gu, "")
		.replace(/\s+/g, " ")
		.trim()
		.toLowerCase();
}

/** Normaliza un término de búsqueda igual que `searchTextOf`. */
export function normalizeSearchTerm(term: string): string {
	return term
		.normalize("NFD")
		.replace(/\p{Diacritic}/gu, "")
		.replace(/\s+/g, " ")
		.trim()
		.toLowerCase();
}
