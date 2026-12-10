import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { limaToUtc } from "../../src/shared/datetime";
import { PenaltiesSection } from "../../src/react-app/pages/admin/PenaltiesSection";
import { mockFetch, renderPage } from "./utils";

const REASON = "Sustento ficticio presentado a la DBU";

const penalty = (id: string, name: string, status: string) => ({
	id,
	student: { fullName: name, studentCode: "20200001" },
	appointments: [{ code: "C-001", specialty: "Medicina General", startsAt: limaToUtc("2026-03-02", 600) }],
	reason: "2 inasistencias injustificadas",
	days: 30,
	startsAt: limaToUtc("2026-03-10", 600),
	endsAt: limaToUtc("2026-04-10"),
	status,
	revocation: status === "revoked" ? { at: limaToUtc("2026-03-11"), by: "Admin Ficticio", reason: REASON } : null,
});

const meta = (total: number) => ({ page: 1, pageSize: 10, total, totalPages: 1 });
const COUNTS = { total: 3, active: 1, completed: 1, revoked: 1 };

const ABSENCE = {
	appointmentId: "cita-1",
	code: "C-009",
	student: { fullName: "Estudiante Pendiente", studentCode: "20200009" },
	specialty: "Odontología",
	doctor: "Doctora Ficticia",
	startsAt: limaToUtc("2026-03-05", 600),
	state: "pending",
};

afterEach(() => {
	vi.unstubAllGlobals();
});

function setup() {
	const fetchMock = mockFetch((url, init) => {
		if (init.method === "POST") {
			if (url.endsWith("/confirm")) return { status: 200, body: { penaltyCreated: true } };
			return url.endsWith("/justify") ? { status: 204 } : { status: 200, body: penalty("p1", "Activa Ficticia", "revoked") };
		}
		if (url.includes("/admin/absences")) return { status: 200, body: { items: [ABSENCE], meta: meta(1) } };
		if (url.includes("/admin/penalties")) {
			const items = url.includes("status=revoked")
				? []
				: [
						penalty("p1", "Activa Ficticia", "active"),
						penalty("p2", "Cumplida Ficticia", "completed"),
						penalty("p3", "Revocada Ficticia", "revoked"),
					];
			return { status: 200, body: { counts: COUNTS, items, meta: meta(items.length) } };
		}
		return undefined;
	});
	renderPage(<PenaltiesSection />);
	const posts = () => fetchMock.mock.calls.filter(([, init]) => init?.method === "POST");
	return { fetchMock, posts, user: userEvent.setup() };
}

const card = async (name: string) => (await screen.findByText(name)).closest("li")!;

describe("PenaltiesSection (FR-006, FR-007)", () => {
	it("muestra las cuatro tarjetas, el fin como último día y revocar solo en la activa", async () => {
		setup();
		const active = await card("Activa Ficticia");
		for (const label of ["Total", "Activas", "Cumplidas", "Revocadas"]) {
			expect(screen.getByText(label, { selector: "p" })).toBeInTheDocument();
		}
		expect(within(active).getByText(/10\/03\/2026 al 09\/04\/2026/)).toBeInTheDocument();
		expect(within(active).getByRole("button", { name: "Revocar penalidad" })).toBeInTheDocument();
		for (const name of ["Cumplida Ficticia", "Revocada Ficticia"]) {
			expect(within(await card(name)).queryByRole("button")).not.toBeInTheDocument();
		}
	});

	it("filtra por estado y avisa si no hay resultados", async () => {
		const { user } = setup();
		await card("Activa Ficticia");
		await user.selectOptions(screen.getByLabelText("Estado"), "revoked");
		expect(await screen.findByText("No hay penalidades con este filtro")).toBeInTheDocument();
	});

	it("revocar exige motivo y cerrar el diálogo no cambia nada", async () => {
		const { user, posts } = setup();
		await user.click(within(await card("Activa Ficticia")).getByRole("button", { name: "Revocar penalidad" }));
		const dialog = screen.getByRole("dialog");
		await user.click(within(dialog).getByRole("button", { name: "Confirmar revocación" }));
		expect(within(dialog).getByText("Indica el motivo (de 10 a 500 caracteres).")).toBeInTheDocument();
		await user.click(within(dialog).getByRole("button", { name: "Cancelar" }));
		expect(posts()).toHaveLength(0);

		await user.click(within(await card("Activa Ficticia")).getByRole("button", { name: "Revocar penalidad" }));
		await user.type(within(screen.getByRole("dialog")).getByLabelText(/Motivo/), REASON);
		await user.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Confirmar revocación" }));
		expect(await screen.findByText("La penalidad quedó revocada.")).toBeInTheDocument();
		expect(posts()[0]![0]).toContain("/admin/penalties/p1/revoke");
	});

	it("confirma y justifica faltas", async () => {
		const { user, posts } = setup();
		const row = await card("Estudiante Pendiente");
		expect(within(row).getByText("Por confirmar")).toBeInTheDocument();
		await user.click(within(row).getByRole("button", { name: "Confirmar" }));
		expect(await screen.findByText("Falta confirmada. Se creó una penalidad.")).toBeInTheDocument();
		await user.click(within(row).getByRole("button", { name: "Justificar" }));
		await user.type(within(screen.getByRole("dialog")).getByLabelText(/Motivo/), REASON);
		await user.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Justificar falta" }));
		expect(await screen.findByText("La falta quedó justificada.")).toBeInTheDocument();
		expect(posts().map(([url]) => String(url))).toEqual([
			"/api/v1/admin/absences/cita-1/confirm",
			"/api/v1/admin/absences/cita-1/justify",
		]);
	});
});
