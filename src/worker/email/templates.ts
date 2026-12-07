/**
 * Plantillas de correo en español. Nunca incluyen contraseñas (FR-035): solo el enlace de un solo
 * uso y su vigencia.
 */
interface TemplateInput {
	baseUrl: string;
	token: string;
	fullName: string;
}

export interface EmailContent {
	subject: string;
	bodyText: string;
	containsLink: true;
}

const SIGNATURE = "Dirección de Bienestar Universitario — UNSCH";

export function activationEmail({ baseUrl, token, fullName }: TemplateInput): EmailContent {
	return {
		subject: "Activa tu cuenta del Sistema de Citas de Bienestar Universitario",
		bodyText: [
			`Hola, ${fullName}:`,
			"",
			"La Dirección de Bienestar Universitario creó tu cuenta en el Sistema Integrado de Citas Médicas.",
			"Para activarla, fija tu contraseña en el siguiente enlace:",
			"",
			`${baseUrl}/activar?token=${token}`,
			"",
			"El enlace sirve una sola vez y vence en 72 horas. Si venció, pide a la DBU que te lo reenvíe.",
			"",
			SIGNATURE,
		].join("\n"),
		containsLink: true,
	};
}

export function resetEmail({ baseUrl, token, fullName }: TemplateInput): EmailContent {
	return {
		subject: "Restablece tu contraseña del Sistema de Citas de Bienestar Universitario",
		bodyText: [
			`Hola, ${fullName}:`,
			"",
			"Recibimos una solicitud para restablecer tu contraseña. Para elegir una nueva, abre el enlace:",
			"",
			`${baseUrl}/restablecer?token=${token}`,
			"",
			"El enlace sirve una sola vez y vence en 30 minutos. Si no lo solicitaste, ignora este mensaje:",
			"tu contraseña actual sigue vigente.",
			"",
			SIGNATURE,
		].join("\n"),
		containsLink: true,
	};
}
