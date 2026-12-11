/** "Gestión de Horarios de Atención" (CU-15; FR-001 a FR-007). */
import { formatDate, limaToUtc } from "@shared/datetime";
import type { AffectedAppointment } from "@shared/appointments";
import type { Schedule } from "@shared/schedules";
import { SHIFT_LABELS, WEEKDAY_LABELS } from "@shared/slots";
import { CalendarCog, Plus } from "lucide-react";
import { useState } from "react";
import { isApiError } from "../../api/client";
import { useDeactivateSchedule, useReopen, useScheduleCatalogs, useSchedules } from "../../api/schedules";
import { Button } from "../../components/Button";
import { Dialog } from "../../components/Dialog";
import { SelectField } from "../../components/SelectField";
import { StatusChip } from "../../components/StatusChip";
import { useToast } from "../../components/Toast";
import { AffectedAppointmentsDialog } from "./AffectedAppointmentsDialog";
import { AgendaWeek } from "./AgendaWeek";
import { ClosureDialog } from "./ClosureDialog";
import { ClosuresList } from "./ClosuresList";
import { ScheduleFormDialog } from "./ScheduleFormDialog";

const day = (date: string) => formatDate(limaToUtc(date));

export function SchedulesSection() {
	const catalogs = useScheduleCatalogs();
	const [doctorId, setDoctorId] = useState("");
	const schedules = useSchedules(doctorId);
	const deactivate = useDeactivateSchedule();
	const toast = useToast();
	const [form, setForm] = useState<{ schedule: Schedule | null } | null>(null);
	const [removing, setRemoving] = useState<Schedule | null>(null);
	const [affected, setAffected] = useState<AffectedAppointment[]>();
	const [closing, setClosing] = useState<{ blockStartsAt?: number } | null>(null);
	const reopen = useReopen();
	const [openedAt] = useState(() => Date.now());

	const doctor = catalogs.data?.doctors.find((item) => item.id === doctorId);
	const rooms = catalogs.data?.rooms ?? [];
	const roomName = (id: string) => rooms.find((room) => room.id === id)?.name ?? id;
	const describe = (schedule: Schedule) =>
		`${schedule.weekdays.map((d) => WEEKDAY_LABELS[d - 1]).join(", ")} · ${schedule.startTime} a ${schedule.endTime}`;

	function closeRemoval() {
		setRemoving(null);
		setAffected(undefined);
		deactivate.reset();
	}

	async function confirmRemoval(confirmation: { confirmedAppointmentIds?: string[]; affectedReason?: string } = {}) {
		if (!removing) return;
		try {
			await deactivate.mutateAsync({ id: removing.id, input: { version: removing.version, ...confirmation } });
			toast.show("Programación dada de baja.");
			closeRemoval();
		} catch (error) {
			// El resto de mensajes del servidor se muestra en el diálogo.
			if (isApiError(error, "APPOINTMENTS_AFFECTED")) setAffected(error.affected);
		}
	}

	return (
		<section id="horarios" aria-labelledby="horarios-titulo" className="scroll-mt-24 rounded-card bg-superficie p-5 shadow-card sm:p-6">
			<div className="flex gap-3">
				<CalendarCog className="mt-1 size-6 shrink-0 text-guinda-700" aria-hidden="true" />
				<div>
					<h1 id="horarios-titulo" className="font-serif text-2xl font-bold text-texto">
						Gestión de Horarios de Atención
					</h1>
					<p className="mt-1 text-sm text-texto-secundario">
						Define los días y turnos de cada médico. El sistema publica bloques de 30 minutos de las próximas 4 semanas.
					</p>
				</div>
			</div>

			<div className="mt-5 flex flex-col gap-3 sm:flex-row sm:items-end">
				<SelectField label="Médico" className="min-w-0 sm:w-96" value={doctorId} onChange={(event) => setDoctorId(event.target.value)}>
					<option value="">Selecciona un médico</option>
					{catalogs.data?.doctors.map((item) => (
						<option key={item.id} value={item.id}>
							{item.fullName} · {item.specialty.name}
							{item.active ? "" : " (No activo)"}
						</option>
					))}
				</SelectField>
				<Button variant="secondary" onClick={() => setClosing({})}>
					Cerrar horarios
				</Button>
				{doctor?.active && (
					<Button icon={<Plus className="size-4" aria-hidden="true" />} onClick={() => setForm({ schedule: null })}>
						Nueva programación
					</Button>
				)}
			</div>
			{catalogs.isError && (
				<p role="alert" className="mt-3 rounded-lg bg-chip-alerta px-4 py-3 text-sm text-guinda-800">
					{catalogs.error.message}
				</p>
			)}

			{doctor && (
				<div className="mt-5 space-y-6">
					{!doctor.active && (
						<p className="rounded-lg bg-advertencia-fondo px-4 py-3 text-sm text-advertencia-texto">
							Médico no activo: solo puedes consultar sus programaciones y darlas de baja.
						</p>
					)}
					<div>
						<h2 className="font-serif text-lg font-semibold text-texto">Programaciones vigentes</h2>
						{schedules.data?.items.length === 0 && <p className="mt-1 text-sm text-texto-secundario">Sin programaciones.</p>}
						<ul className="mt-2 space-y-2">
							{schedules.data?.items.map((schedule) => (
								<li key={schedule.id} className="flex flex-col gap-2 rounded-lg bg-superficie-sutil p-3 sm:flex-row sm:items-center sm:justify-between">
									<div className="min-w-0 text-sm">
										<p className="font-semibold text-texto">{describe(schedule)}</p>
										<p className="text-texto-secundario">
											{roomName(schedule.roomId)} · Vigente del {day(schedule.validFrom)} al {day(schedule.validTo)}
										</p>
										<StatusChip label={SHIFT_LABELS[schedule.shift]} tone="neutral" />
									</div>
									<div className="flex flex-wrap gap-2">
										{doctor.active && (
											<Button variant="secondary" className="px-3 py-1.5 text-sm" aria-label={`Modificar ${describe(schedule)}`} onClick={() => setForm({ schedule })}>
												Modificar
											</Button>
										)}
										<Button variant="ghost" className="px-3 py-1.5 text-sm" aria-label={`Dar de baja ${describe(schedule)}`} onClick={() => setRemoving(schedule)}>
											Dar de baja
										</Button>
									</div>
								</li>
							))}
						</ul>
					</div>
					<AgendaWeek
						key={doctor.id}
						doctorId={doctor.id}
						renderActions={(block) => {
							if (block.startsAt <= openedAt) return null;
							const closed = block.closureReason !== null && block.closureReason !== undefined;
							if (!closed && block.state === "unavailable") return null;
							return (
								<button
									type="button"
									className="mt-1 text-xs font-semibold text-guinda-700 underline"
									onClick={() =>
										closed
											? reopen.mutate({ kind: "blocks", id: block.id }, { onSuccess: () => toast.show("Bloque reabierto.") })
											: setClosing({ blockStartsAt: block.startsAt })
									}
								>
									{closed ? "Reabrir" : "Cerrar"}
								</button>
							);
						}}
					/>
				</div>
			)}

			<div className="mt-6">
				<ClosuresList />
			</div>

			{closing && <ClosureDialog doctor={doctor} blockStartsAt={closing.blockStartsAt} onClose={() => setClosing(null)} />}
			{affected && (
				<AffectedAppointmentsDialog
					affected={affected}
					loading={deactivate.isPending}
					error={deactivate.error && deactivate.error.code !== "APPOINTMENTS_AFFECTED" ? deactivate.error.message : null}
					onClose={closeRemoval}
					onConfirm={(confirmedAppointmentIds, affectedReason) => void confirmRemoval({ confirmedAppointmentIds, affectedReason })}
				/>
			)}
			{form && doctor && <ScheduleFormDialog doctor={doctor} rooms={rooms} schedule={form.schedule} onClose={() => setForm(null)} />}
			<Dialog
				open={removing !== null && !affected}
				title="Dar de baja la programación"
				description={removing ? `${describe(removing)}. Los bloques futuros dejarán de ofrecerse.` : ""}
				onClose={closeRemoval}
				footer={
					<>
						<Button variant="secondary" onClick={closeRemoval}>
							Volver
						</Button>
						<Button variant="danger" loading={deactivate.isPending} onClick={() => void confirmRemoval()}>
							Confirmar baja
						</Button>
					</>
				}
			>
				{deactivate.error && (
					<p role="alert" className="rounded-lg bg-chip-alerta px-4 py-3 text-sm font-medium text-guinda-800">
						{deactivate.error.message}
					</p>
				)}
			</Dialog>
		</section>
	);
}
