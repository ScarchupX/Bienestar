/** Respuestas simuladas de la reserva. Datos ficticios. */
import type { Availability, SpecialtyWithDoctors } from "@shared/appointments";
import { addLimaDays, limaToUtc, limaWeekStart, utcToLimaParts } from "@shared/datetime";
import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { mockFetch, type FetchHandler } from "./utils";

export const next = () => userEvent.click(screen.getByRole("button", { name: "Continuar" }));
export const back = () => userEvent.click(screen.getByRole("button", { name: "Atrás" }));

/** Paso 1: elige especialidad y médico. */
export async function chooseDoctor(specialtyId = "esp-medicina", doctorId = "m1") {
	await screen.findByRole("option", { name: "Medicina General" });
	await userEvent.selectOptions(screen.getByLabelText("Especialidad Médica"), specialtyId);
	await userEvent.selectOptions(screen.getByLabelText("Médico Responsable"), doctorId);
}

export async function toSchedule() {
	await chooseDoctor();
	await next();
}

export async function pickSlot() {
	await userEvent.click(await screen.findByRole("button", { name: /08:00 - 08:30.*Disponible/ }));
}

/** Pasos 1 y 2 completos: deja la página en el paso 3. */
export async function toSummary() {
	await toSchedule();
	await pickSlot();
	await next();
}

/** La semana que la página muestra al abrir. */
export function weekStartShown(): string {
	const now = Date.now();
	return limaWeekStart(utcToLimaParts(now).weekday === 7 ? now + 86_400_000 : now);
}

export const SPECIALTIES: { items: SpecialtyWithDoctors[] } = {
	items: [
		{
			id: "esp-medicina",
			name: "Medicina General",
			description: "Consulta general",
			scheduleInfo: "Lun–Vie 08:00–18:00",
			bookable: true,
			doctors: [
				{ id: "m1", fullName: "Carlos Mendoza Prueba", initials: "MP", licenseNumber: "10001", shifts: ["morning"], rooms: ["Consultorio 1"] },
			],
		},
		{ id: "esp-topico", name: "Tópico de Urgencias", description: "Urgencias", scheduleInfo: "24 h", bookable: false, doctors: [] },
	],
};

export function blockStart(minute: number, dayOffset = 5): number {
	return limaToUtc(addLimaDays(weekStartShown(), dayOffset), minute);
}

/** Sábado con tres bloques; viernes agotado; la semana siguiente sin programación. */
export function AVAILABILITY(weekStart: string, over: Partial<Availability> = {}): Availability {
	const current = weekStart === weekStartShown();
	return {
		month: { available: 12, occupied: 3 },
		days: [0, 1, 2, 3, 4, 5].map((offset) => {
			const date = addLimaDays(weekStart, offset);
			const block = (minute: number, state: "available" | "occupied" | "unavailable") => ({
				id: `b-${minute}`,
				startsAt: limaToUtc(date, minute),
				endsAt: limaToUtc(date, minute + 30),
				shift: "morning" as const,
				state,
				room: "Consultorio 1",
				lateNotice: minute === 480,
			});
			if (current && offset === 5) {
				return { date, state: "open" as const, freeCount: 1, blocks: [block(480, "available"), block(510, "occupied"), block(540, "unavailable")] };
			}
			if (current && offset === 4) return { date, state: "full" as const, freeCount: 0, blocks: [block(480, "occupied")] };
			return { date, state: "none" as const, freeCount: 0, blocks: [] };
		}),
		...over,
	};
}

export function mockBooking(extra: FetchHandler = () => undefined, over: Partial<Availability> = {}) {
	return mockFetch((url, init) => {
		const custom = extra(url, init);
		if (custom) return custom;
		if (url.endsWith("/specialties")) return { status: 200, body: SPECIALTIES };
		if (url.includes("/availability?")) {
			const weekStart = new URL(url, "http://localhost").searchParams.get("weekStart")!;
			return { status: 200, body: AVAILABILITY(weekStart, over) };
		}
		if (url.endsWith("/me/profile")) {
			return {
				status: 200,
				body: { id: "e1", role: "student", firstNames: "Diego", lastNames: "Prueba Ejemplo", studentCode: "20260001", school: "Ingeniería de Sistemas", dni: "72000001", email: "estudiante1.demo@unsch.edu.pe", phone: null, passwordChangedAt: null },
			};
		}
		return undefined;
	});
}
