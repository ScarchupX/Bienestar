import { describe, expect, it, vi } from "vitest";
import { CloudflareEmailSender } from "../../src/worker/email/cloudflare-email-sender";

describe("CloudflareEmailSender (research R6)", () => {
	it("envía destinatario, remitente, asunto y texto por el binding", async () => {
		const send = vi.fn(async () => ({ messageId: "m-1" }));
		const sender = new CloudflareEmailSender({ send }, "avisos@ejemplo.test");
		const id = await sender.send({ to: "a@ejemplo.test", subject: "Asunto", bodyText: "Texto", containsLink: false });
		expect(id).toBe("m-1");
		expect(send).toHaveBeenCalledExactlyOnceWith({
			to: "a@ejemplo.test",
			from: "avisos@ejemplo.test",
			subject: "Asunto",
			text: "Texto",
		});
	});
});
