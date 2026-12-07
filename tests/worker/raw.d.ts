/** Importación de archivos de texto con `?raw` (Vite). */
declare module "*.sql?raw" {
	const content: string;
	export default content;
}
