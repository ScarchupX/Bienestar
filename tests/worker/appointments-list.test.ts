/** CU-08 (RF12): historial, indicadores, pestañas, búsqueda y orden (FR-031 a FR-033). */
import type { Appointment, AppointmentList } from "@shared/appointments";
import { limaToUtc, utcToLimaParts } from "@shared/datetime";
import { beforeAll, describe, expect, it } from "vitest";
import { apiFetch, json } from "./helpers";
import {
	createDoctor,
	createStudent,
	DAY,
	insertAppointment,
	insertBlock,
	insertPenalty,
	seedSpecialty,
	slotAt,
	type TestDoctor,
} from "./schedule-helpers";

let student: Awaited<ReturnType<typeof createStudent>>;
let medicine: TestDoctor;
let nutrition: TestDoctor;
const ids: Record<string, string> = {};

async function add(key: string, doctor: TestDoctor, startsAt: number, status: Parameters<typeof insertAppointment>[2] = {}) {
	ids[key] = await insertAppointment(student.id, await insertBlock(doctor, startsAt), status);
}

const list = async (query = "", cookie = student.cookie) => json<AppointmentList>(await apiFetch(`/me/appointments${query}`, { cookie }));

beforeAll(async () => {
	student = await createStudent();
	medicine = await createDoctor();
	nutrition = await createDoctor({ specialtyId: await seedSpecialty("esp-nutricion", "Nutrición") });
	const lastYear = limaToUtc(`${utcToLimaParts(Date.now()).year - 1}-12-31`, 23 * 60);
	// La pasada primero: el trigger de especialidad mira las citas futuras ya registradas.
	await add("pending", medicine, slotAt(-1 * DAY));
	await add("far", medicine, slotAt(9 * DAY));
	await add("near", nutrition, slotAt(3 * DAY));
	await add("attended", medicine, slotAt(-2 * DAY), { status: "attended" });
	await add("oldAttended", medicine, lastYear, { status: "attended" });
	await add("noShow", medicine, slotAt(-3 * DAY), { status: "no_show" });
	await add("cancelled", nutrition, slotAt(5 * DAY), { status: "cancelled" });
	await add("required", medicine, slotAt(7 * DAY), { status: "reschedule_required" });
	const other = await createStudent();
	await insertAppointment(other.id, await insertBlock(medicine, slotAt(11 * DAY)));
});

describe("Mis Citas", () => {
	it("calcula indicadores y conteos, solo con las citas propias", async () => {
		const body = await list();
		const yearStart = limaToUtc(`${utcToLimaParts(Date.now()).year}-01-01`);
		expect(body.counts).toEqual({ all: 8, scheduled: 4, attended: 2, cancelled: 1 });
		expect(body.kpis).toEqual({
			total: 8,
			upcoming: 2,
			nextStartsAt: slotAt(3 * DAY),
			attendedThisYear: slotAt(-2 * DAY) >= yearStart ? 1 : 0,
			noShows: 1,
			hasActivePenalty: false,
		});
		expect(body.meta).toEqual({ page: 1, pageSize: 10, total: 8, totalPages: 1 });
	});

	it("ordena: reprogramación requerida, próximas (la más cercana arriba) y el resto (la más reciente arriba)", async () => {
		const { items } = await list();
		expect(items.map((item) => item.id)).toEqual(
			["required", "near", "far", "cancelled", "pending", "attended", "noShow", "oldAttended"].map((key) => ids[key]),
		);
		expect(items.find((item) => item.id === ids.pending)).toMatchObject({ pendingRecord: true, actions: { canCancel: false } });
		expect(items[0]).toMatchObject({ status: "reschedule_required", dbuReason: "Motivo de la DBU" });
	});

	it("las pestañas filtran y las inasistencias solo salen en Todas", async () => {
		expect((await list("?tab=scheduled")).items.map((item) => item.id)).toEqual(["required", "near", "far", "pending"].map((key) => ids[key]));
		expect((await list("?tab=attended")).items).toHaveLength(2);
		expect((await list("?tab=cancelled")).items.map((item) => item.id)).toEqual([ids.cancelled]);
	});

	it("busca por especialidad o médico sin tildes ni mayúsculas y conserva los conteos", async () => {
		const bySpecialty = await list("?q=NUTRICION");
		expect(bySpecialty.items.map((item) => item.id)).toEqual([ids.near, ids.cancelled]);
		expect(bySpecialty.meta.total).toBe(2);
		expect(bySpecialty.counts.all).toBe(8);
		const surname = medicine.lastNames.split(" ")[0]!.toUpperCase();
		expect((await list(`?q=${encodeURIComponent(surname)}&tab=attended`)).items).toHaveLength(2);
		expect((await list("?q=zzzz")).items).toEqual([]);
	});

	it("pagina de 10 en 10 e informa la sanción activa", async () => {
		const many = await createStudent();
		for (let index = 0; index < 11; index += 1) {
			await insertAppointment(many.id, await insertBlock(medicine, slotAt((20 + index) * DAY)), { status: "cancelled" });
		}
		await insertPenalty(many.id);
		const second = await list("?page=2", many.cookie);
		expect(second.items).toHaveLength(1);
		expect(second.meta).toEqual({ page: 2, pageSize: 10, total: 11, totalPages: 2 });
		expect(second.kpis.hasActivePenalty).toBe(true);
	});

	it("una cita ajena responde 404", async () => {
		const other = await createStudent();
		const response = await apiFetch(`/me/appointments/${ids.near}`, { cookie: other.cookie });
		expect(response.status).toBe(404);
		expect((await list("", other.cookie)).items as Appointment[]).toEqual([]);
	});
});
