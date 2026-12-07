/**
 * Puerto de envío de correo (constitución III, research R7). En la feature 001 el único adaptador
 * es la bandeja simulada; el envío real se agrega después sin cambiar a quien llama.
 */
export interface EmailMessage {
	to: string;
	userId?: string | null;
	subject: string;
	bodyText: string;
	containsLink: boolean;
}

export interface EmailSender {
	send(message: EmailMessage, now?: number): Promise<string>;
}
