/** Une clases CSS ignorando los valores vacíos. */
export function cn(...classes: Array<string | false | null | undefined>): string {
	return classes.filter(Boolean).join(" ");
}
