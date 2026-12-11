/** Respuesta fija para desarrollo y pruebas: no consulta ningún servicio externo (FR-024). */
import type { Assistant } from "./assistant";

export const simulatedAssistant: Assistant = {
	simulated: true,
	async answer() {
		return "Modo simulado: aquí respondería el asistente virtual. Para cancelar o reprogramar una cita, entra a Mis Citas.";
	},
};
