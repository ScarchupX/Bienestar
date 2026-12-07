import type { Db } from "../db/client";
import { correoSimulado } from "../db/schema";
import type { EmailMessage, EmailSender } from "./email-sender";

/** Guarda el correo en `correo_simulado`, visible solo para el administrador (FR-023). */
export class OutboxEmailSender implements EmailSender {
	constructor(private readonly db: Db) {}

	/** Sentencia para usarla dentro de un `batch` atómico. */
	buildStatement(message: EmailMessage, now = Date.now()) {
		const id = crypto.randomUUID();
		const statement = this.db.insert(correoSimulado).values({
			id,
			toEmail: message.to,
			usuarioId: message.userId ?? null,
			subject: message.subject,
			bodyText: message.bodyText,
			containsLink: message.containsLink ? 1 : 0,
			createdAt: now,
		});
		return { id, statement };
	}

	async send(message: EmailMessage, now = Date.now()): Promise<string> {
		const { id, statement } = this.buildStatement(message, now);
		await statement;
		return id;
	}
}
