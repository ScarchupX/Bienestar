import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { NotificationBell } from "../../src/react-app/layout/NotificationBell";
import { mockFetch, renderPage } from "./utils";

afterEach(() => vi.unstubAllGlobals());

const item = (id: string, title: string, readAt: number | null) => ({
	id,
	type: "appointment_booked",
	title,
	message: `Mensaje de ${title}`,
	createdAt: Date.UTC(2026, 2, 10, 15),
	readAt,
});

function setup(items = [item("n1", "Cita reservada", null), item("n2", "Cita cancelada", 1)]) {
	const fetchMock = mockFetch((url, init) => {
		if (init.method === "POST") return { status: 204 };
		if (!url.includes("/me/notifications")) return undefined;
		return {
			status: 200,
			body: { unread: items.filter((entry) => !entry.readAt).length, items, meta: { page: 1, pageSize: 10, total: items.length, totalPages: 1 } },
		};
	});
	renderPage(<NotificationBell />);
	const posts = () => fetchMock.mock.calls.filter(([, init]) => init?.method === "POST").map(([url]) => String(url));
	return { posts, user: userEvent.setup() };
}

describe("NotificationBell (FR-012)", () => {
	it("muestra el contador y distingue leídas de no leídas con texto", async () => {
		const { user, posts } = setup();
		await user.click(await screen.findByRole("button", { name: "Notificaciones, 1 sin leer" }));
		const panel = within(screen.getByRole("region", { name: "Notificaciones" }));
		const unread = panel.getByText("Cita reservada").closest("li")!;
		expect(within(unread).getByText("No leída")).toBeInTheDocument();
		expect(within(panel.getByText("Cita cancelada").closest("li")!).queryByText("No leída")).not.toBeInTheDocument();
		await user.click(within(unread).getByRole("button", { name: "Marcar como leída" }));
		await user.click(panel.getByRole("button", { name: "Marcar todas como leídas" }));
		expect(posts()).toEqual(["/api/v1/me/notifications/n1/read", "/api/v1/me/notifications/read-all"]);
	});

	it("se abre con el teclado y Escape la cierra devolviendo el foco", async () => {
		const { user } = setup();
		const bell = await screen.findByRole("button", { name: /sin leer/ });
		await user.tab();
		expect(bell).toHaveFocus();
		await user.keyboard("{Enter}");
		expect(screen.getByRole("region", { name: "Notificaciones" })).toBeInTheDocument();
		await user.tab();
		await user.keyboard("{Escape}");
		expect(screen.queryByRole("region", { name: "Notificaciones" })).not.toBeInTheDocument();
		expect(bell).toHaveFocus();
	});

	it("sin notificaciones conserva el estado vacío y no muestra contador", async () => {
		const { user } = setup([]);
		await user.click(screen.getByRole("button", { name: "Notificaciones" }));
		expect(await screen.findByText("No tienes notificaciones")).toBeInTheDocument();
		expect(screen.queryByRole("button", { name: "Marcar todas como leídas" })).not.toBeInTheDocument();
	});
});
