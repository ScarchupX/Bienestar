import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { CancelDialog } from "../../src/react-app/pages/appointments/CancelDialog";
import { appointment, CANCELLED } from "./appointment-fixtures";
import { mockFetch, renderPage } from "./utils";

afterEach(() => vi.unstubAllGlobals());

const onClose = vi.fn();
const late = appointment({ actions: { ...appointment().actions, wouldBeLate: true, cancellationsThisCycle: 2 } });
const reason = () => screen.getByLabelText(/Motivo de la cancelación/);
const confirm = () => within(screen.getByRole("dialog")).getByRole("button", { name: "Cancelar cita" });
const posts = (fetchMock: ReturnType<typeof mockFetch>) => fetchMock.mock.calls.filter(([, init]) => init?.method === "POST");

describe("cancelar cita (CU-06)", () => {
	it("exige el motivo antes de enviar", async () => {
		const fetchMock = mockFetch(() => ({ status: 200, body: CANCELLED }));
		renderPage(<CancelDialog appointment={appointment()} onClose={onClose} />);
		await userEvent.click(confirm());
		expect(screen.getByText(/entre 5 y 300/)).toBeInTheDocument();
		expect(posts(fetchMock)).toHaveLength(0);
	});

	it("advierte la cancelación tardía y las 2 del ciclo sin impedir confirmar", async () => {
		const fetchMock = mockFetch(() => ({ status: 200, body: CANCELLED }));
		onClose.mockClear();
		renderPage(<CancelDialog appointment={late} onClose={onClose} />);
		expect(screen.getByText(/cancelación tardía/i)).toBeInTheDocument();
		expect(screen.getByText(/Ya registras 2 cancelaciones/)).toBeInTheDocument();
		await userEvent.type(reason(), "Cruce con un examen");
		await userEvent.click(confirm());
		await vi.waitFor(() => expect(onClose).toHaveBeenCalled());
		expect(JSON.parse(String(posts(fetchMock)[0]![1]!.body))).toEqual({
			reason: "Cruce con un examen",
			version: 1,
			acknowledgeLate: true,
		});
	});

	it("cerrar no cambia nada", async () => {
		const fetchMock = mockFetch(() => ({ status: 200, body: CANCELLED }));
		onClose.mockClear();
		renderPage(<CancelDialog appointment={appointment()} onClose={onClose} />);
		expect(screen.queryByText(/tardía/i)).not.toBeInTheDocument();
		await userEvent.click(screen.getByRole("button", { name: "Volver" }));
		expect(onClose).toHaveBeenCalled();
		expect(posts(fetchMock)).toHaveLength(0);
	});

	it("un error de red conserva el texto escrito", async () => {
		mockFetch(() => ({ status: 500, body: { error: { code: "INTERNAL_ERROR", message: "Ocurrió un error inesperado." } } }));
		renderPage(<CancelDialog appointment={appointment()} onClose={onClose} />);
		await userEvent.type(reason(), "Cruce con un examen");
		await userEvent.click(confirm());
		expect(await screen.findByRole("alert")).toHaveTextContent("Ocurrió un error inesperado.");
		expect(reason()).toHaveValue("Cruce con un examen");
	});
});
