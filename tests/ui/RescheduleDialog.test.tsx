import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { RescheduleDialog } from "../../src/react-app/pages/appointments/RescheduleDialog";
import { appointment } from "./appointment-fixtures";
import { mockBooking } from "./booking-fixtures";
import { renderPage, type FetchHandler } from "./utils";

afterEach(() => vi.unstubAllGlobals());

const onClose = vi.fn();
const post: (status: number, body: unknown) => FetchHandler = (status, body) => (url, init) =>
	url.endsWith("/reschedule") && init.method === "POST" ? { status, body } : undefined;
const confirm = () => within(screen.getByRole("dialog")).getByRole("button", { name: "Confirmar nuevo horario" });
const slot = () => screen.findByRole("button", { name: /08:00 - 08:30.*Disponible/ });

describe("reprogramar cita (CU-07)", () => {
	it("no confirma sin bloque; advierte la tardía y envía el bloque elegido", async () => {
		const fetchMock = mockBooking(post(200, appointment({ rescheduled: true })));
		onClose.mockClear();
		const late = appointment({ actions: { ...appointment().actions, wouldBeLate: true } });
		renderPage(<RescheduleDialog appointment={late} onClose={onClose} />);
		expect(screen.getByText(/cambio tardío/i)).toBeInTheDocument();
		expect(confirm()).toBeDisabled();
		await userEvent.click(await slot());
		await userEvent.click(confirm());
		await vi.waitFor(() => expect(onClose).toHaveBeenCalled());
		const call = fetchMock.mock.calls.find(([, init]) => init?.method === "POST")!;
		expect(JSON.parse(String(call[1]!.body))).toEqual({ blockId: "b-480", version: 1, acknowledgeLate: true });
	});

	it("avisa si el bloque ya fue tomado y pide elegir otro", async () => {
		const message = "El horario seleccionado acaba de ser reservado. Elige otro.";
		mockBooking(post(409, { error: { code: "SLOT_TAKEN", message } }));
		renderPage(<RescheduleDialog appointment={appointment()} onClose={onClose} />);
		await userEvent.click(await slot());
		await userEvent.click(confirm());
		expect(await screen.findByRole("alert")).toHaveTextContent(message);
		expect(confirm()).toBeDisabled();
	});

	it("el estudiante suspendido ve motivo y fecha y no puede confirmar", async () => {
		mockBooking();
		const blocked = appointment({
			actions: {
				...appointment().actions,
				canReschedule: false,
				blockedByPenalty: { reason: "2 inasistencias injustificadas", endsAt: Date.UTC(2027, 0, 5, 17) },
			},
		});
		renderPage(<RescheduleDialog appointment={blocked} onClose={onClose} />);
		expect(screen.getByRole("alert")).toHaveTextContent("No puedes reservar hasta el 05/01/2027: 2 inasistencias injustificadas.");
		expect(confirm()).toBeDisabled();
	});
});
