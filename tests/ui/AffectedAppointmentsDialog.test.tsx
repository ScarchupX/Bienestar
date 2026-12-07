import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { AffectedAppointmentsDialog } from "../../src/react-app/pages/admin/AffectedAppointmentsDialog";
import { renderPage } from "./utils";

const affected = [
	{ id: "c1", code: "C-2026-00001", studentName: "Ana Prueba Ejemplo", studentCode: "20260001", startsAt: Date.UTC(2027, 0, 11, 13) },
];

function setup(reason?: string) {
	const onConfirm = vi.fn();
	const onClose = vi.fn();
	renderPage(<AffectedAppointmentsDialog affected={affected} fixedReason={reason} onConfirm={onConfirm} onClose={onClose} />);
	return { onConfirm, onClose };
}

describe("citas afectadas (FR-012)", () => {
	it("lista nombre, código y hora, sin motivo de consulta, y exige el motivo", async () => {
		const { onConfirm } = setup();
		expect(screen.getByText(/Ana Prueba Ejemplo/)).toBeInTheDocument();
		expect(screen.getByText(/20260001/)).toBeInTheDocument();
		expect(screen.getByText(/11\/01\/2027 08:00/)).toBeInTheDocument();
		await userEvent.click(screen.getByRole("button", { name: "Confirmar y aplicar" }));
		expect(onConfirm).not.toHaveBeenCalled();
		await userEvent.type(screen.getByLabelText(/Motivo que verá el estudiante/), "Ausencia del profesional");
		await userEvent.click(screen.getByRole("button", { name: "Confirmar y aplicar" }));
		expect(onConfirm).toHaveBeenCalledWith(["c1"], "Ausencia del profesional");
	});

	it("con un motivo ya definido lo muestra; cancelar no envía nada", async () => {
		const { onConfirm, onClose } = setup("Licencia del profesional");
		expect(screen.getByText(/Licencia del profesional/)).toBeInTheDocument();
		await userEvent.click(screen.getByRole("button", { name: "Volver" }));
		expect(onClose).toHaveBeenCalled();
		expect(onConfirm).not.toHaveBeenCalled();
	});
});
