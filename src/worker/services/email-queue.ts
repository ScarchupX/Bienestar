/**
 * Cola de correo (FR-013, FR-014; research R6). La procesa la tarea de 15 minutos, sin reintentos; un
 * fallo nunca toca la operación que originó el aviso. Todo se escribe en sentencias de conjunto para
 * caber en el límite de consultas del plan gratuito.
 */
import { renderNotification, type NotificationData, type NotificationType } from "@shared/notifications";
import { sql, type SQL } from "drizzle-orm";
import { z } from "zod";
import type { Db } from "../db/client";
import { CloudflareEmailSender } from "../email/cloudflare-email-sender";
import type { EmailSender } from "../email/email-sender";
import type { Bindings } from "../env";
import { errorText, inList, runStatements } from "./db-utils";

// shortcut: 40 por ejecución (el plan gratuito admite 50 subpeticiones); subir el lote o usar Queues
// si la cola crece más de 160 correos por hora.
const BATCH = 40;
const EMAIL = z.email();
const SIGNATURE = "Dirección de Bienestar Universitario — UNSCH";

interface Pending {
	id: string;
	type: NotificationType;
	data: string;
	userId: string;
	email: string;
}

interface Outcome {
	id: string;
	userId: string;
	type: NotificationType;
	status: "sent" | "simulated" | "failed";
	toEmail: string;
	subject: string;
	body: string;
	error: string | null;
}

const field = (name: string) => sql.raw(`value ->> '$.${name}'`);

/** Guarda el resultado de cada envío y alerta a los administradores de los fallidos. */
function saveStatements(outcomes: Outcome[], now: number): SQL[] {
	const rows = sql`json_each(${JSON.stringify(outcomes)})`;
	const failed = sql`json_each(${JSON.stringify(outcomes.filter((item) => item.status === "failed"))})`;
	return [
		sql`UPDATE notificacion_salida SET status = o.status, to_email = o.toEmail, subject = o.subject,
				body_text = o.body, error = o.error, processed_at = ${now}
			FROM (SELECT ${field("id")} AS id, ${field("status")} AS status, ${field("toEmail")} AS toEmail,
				${field("subject")} AS subject, ${field("body")} AS body, ${field("error")} AS error FROM ${rows}) o
			WHERE notificacion_salida.notificacion_id = o.id`,
		sql`INSERT INTO correo_simulado (id, to_email, usuario_id, subject, body_text, contains_link, created_at)
			SELECT lower(hex(randomblob(16))), ${field("toEmail")}, ${field("userId")}, ${field("subject")}, ${field("body")}, 0, ${now}
			FROM ${rows} WHERE ${field("status")} = 'simulated'`,
		sql`INSERT INTO notificacion (id, usuario_id, type, data, created_at)
			SELECT lower(hex(randomblob(16))), u.id, 'email_failed',
				json_object('recipient', ${field("toEmail")}, 'notificationType', ${field("type")}, 'error', ${field("error")}), ${now}
			FROM ${failed}, usuario u WHERE u.role = 'admin' AND u.status = 'active'`,
	];
}

function toOutcome(item: Pending, status: Outcome["status"], error: string | null = null): Outcome {
	const { title, message } = renderNotification(item.type, JSON.parse(item.data) as NotificationData);
	return {
		id: item.id,
		userId: item.userId,
		type: item.type,
		status,
		toEmail: item.email,
		subject: title,
		body: `${message}\n\n${SIGNATURE}`,
		error,
	};
}

async function load(db: Db, status: "pending" | "sending"): Promise<Pending[]> {
	return db.all<Pending>(sql`
		SELECT n.id AS id, n.type AS type, n.data AS data, u.id AS userId, u.email AS email
		FROM notificacion_salida s
		JOIN notificacion n ON n.id = s.notificacion_id
		JOIN usuario u ON u.id = n.usuario_id
		WHERE s.status = ${status}
		ORDER BY n.created_at, n.id LIMIT ${BATCH}`);
}

/** Adaptador real, o `null` si el envío no está habilitado: el correo va a la bandeja simulada. */
function realSender(env: Bindings): EmailSender | null {
	if (env.EMAIL_ENABLED !== "true") return null;
	if (env.EMAIL && env.EMAIL_FROM) return new CloudflareEmailSender(env.EMAIL, env.EMAIL_FROM);
	return {
		send: () => Promise.reject(new Error("Falta configurar el binding EMAIL o EMAIL_FROM.")),
	};
}

async function deliver(sender: EmailSender, item: Pending): Promise<Outcome> {
	const outcome = toOutcome(item, "sent");
	try {
		await sender.send({ to: item.email, userId: item.userId, subject: outcome.subject, bodyText: outcome.body, containsLink: false });
		return outcome;
	} catch (error) {
		return { ...outcome, status: "failed", error: errorText(error).trim().slice(0, 300) || "Error desconocido." };
	}
}

export async function processEmailQueue(db: Db, env: Bindings, now: number): Promise<void> {
	// Una ejecución anterior se cortó a medias: no se sabe si salió, así que no se reintenta.
	const interrupted = (await load(db, "sending")).map((item) => toOutcome(item, "failed", "El envío quedó interrumpido."));
	const pending = await load(db, "pending");
	const sender = realSender(env);
	const invalid = pending.filter((item) => !EMAIL.safeParse(item.email).success);
	const valid = pending.filter((item) => !invalid.includes(item));
	const outcomes = [...interrupted, ...invalid.map((item) => toOutcome(item, "failed", "El correo está vacío o no es válido."))];
	if (sender && valid.length > 0) {
		await db.run(sql`UPDATE notificacion_salida SET status = 'sending' WHERE notificacion_id IN ${inList(valid.map((item) => item.id))}`);
		for (const item of valid) outcomes.push(await deliver(sender, item));
	} else {
		outcomes.push(...valid.map((item) => toOutcome(item, "simulated")));
	}
	if (outcomes.length > 0) await runStatements(db, saveStatements(outcomes, now));
}
