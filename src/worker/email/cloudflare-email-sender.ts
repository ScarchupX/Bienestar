/** Envío real por Cloudflare Email Service (research R6). Solo se usa con `EMAIL_ENABLED=true`. */
import type { EmailMessage, EmailSender } from "./email-sender";

/** Parte del binding `send_email` que se usa. */
export interface EmailBinding {
	send(message: { to: string; from: string; subject: string; text: string }): Promise<{ messageId?: string } | void>;
}

export class CloudflareEmailSender implements EmailSender {
	constructor(
		private readonly binding: EmailBinding,
		private readonly from: string,
	) {}

	async send(message: EmailMessage): Promise<string> {
		const result = await this.binding.send({ to: message.to, from: this.from, subject: message.subject, text: message.bodyText });
		return result?.messageId ?? "";
	}
}
