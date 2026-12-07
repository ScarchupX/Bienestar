import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { UserRow } from "../../src/react-app/api/admin";
import { StatusChangeDialog, type StatusAction } from "../../src/react-app/pages/admin/StatusChangeDialog";
import { mockFetch, renderPage } from "./utils";

const USER: UserRow = {
	id: "u1",
	fullName: "QUISPE HUAMÁN, JUAN CARLOS",
	initials: "QH",
	email: "juan.quispe.demo@unsch.edu.pe",
	dni: "70912384",
	code: "20190844",
	role: "student",
	roleLabel: "Estudiante",
	affiliation: { title: "Ingeniería de Sistemas", subtitle: null },
	status: "active",
	activationPending: false,
	version: 3,
};

function Harness({ action }: { action: StatusAction }) {
	const [open, setOpen] = useState(false);
	return (
		<>
			<button type="button" onClick={() => setOpen(true)}>
				Abrir
			</button>
			<StatusChangeDialog user={open ? USER : null} action={action} onClose={() => setOpen(false)} />
		</>
	);
}

afterEach(() => {
	vi.unstubAllGlobals();
});

describe("StatusChangeDialog (FR-030, CHK030)", () => {
	it("nombra al usuario y la acción, y exige el motivo para suspender", async () => {
		const fetchMock = mockFetch(() => ({ status: 200, body: { ...USER, status: "suspended" } }));
		renderPage(<Harness action="suspend" />);
		await userEvent.click(screen.getByRole("button", { name: "Abrir" }));
		const dialog = screen.getByRole("dialog", { name: "Suspender a QUISPE HUAMÁN, JUAN CARLOS" });
		expect(dialog).toBeInTheDocument();
		await userEvent.click(screen.getByRole("button", { name: "Suspender cuenta" }));
		expect(await screen.findByText("Indica el motivo (mínimo 5 caracteres).")).toBeInTheDocument();
		expect(fetchMock).not.toHaveBeenCalled();

		await userEvent.type(screen.getByLabelText(/Motivo/), "Uso indebido del sistema");
		await userEvent.click(screen.getByRole("button", { name: "Suspender cuenta" }));
		await vi.waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
		const [url, init] = fetchMock.mock.calls[0]!;
		expect(String(url)).toBe("/api/v1/admin/users/u1/status");
		expect(JSON.parse(String(init?.body))).toEqual({ status: "suspended", reason: "Uso indebido del sistema", version: 3 });
	});

	it("activar no pide motivo", async () => {
		mockFetch(() => ({ status: 200, body: USER }));
		renderPage(<Harness action="activate" />);
		await userEvent.click(screen.getByRole("button", { name: "Abrir" }));
		expect(screen.getByRole("dialog", { name: "Activar a QUISPE HUAMÁN, JUAN CARLOS" })).toBeInTheDocument();
		expect(screen.queryByLabelText(/Motivo/)).not.toBeInTheDocument();
	});

	it("atrapa el foco, Esc cierra y el foco vuelve al botón que lo abrió", async () => {
		mockFetch(() => undefined);
		renderPage(<Harness action="deactivate" />);
		const opener = screen.getByRole("button", { name: "Abrir" });
		await userEvent.click(opener);
		const dialog = screen.getByRole("dialog", { name: "Desactivar a QUISPE HUAMÁN, JUAN CARLOS" });
		for (let i = 0; i < 6; i++) {
			await userEvent.tab();
			expect(dialog.contains(document.activeElement)).toBe(true);
		}
		await userEvent.keyboard("{Escape}");
		expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
		expect(opener).toHaveFocus();
	});
});
