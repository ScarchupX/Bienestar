/** Alta y modificación de una programación semanal (FR-002 a FR-005). */
import type { AffectedAppointment } from "@shared/appointments";
import { addLimaDays, minuteToTime, timeToMinute, utcToLimaParts } from "@shared/datetime";
import type { Room, Schedule, ScheduleCatalogs } from "@shared/schedules";
import { fieldErrors } from "@shared/schemas/common";
import { scheduleInput, type ScheduleInput } from "@shared/schemas/schedules";
import { SHIFT_BOUNDARY_MINUTE, SHIFT_LABELS, SLOT_MINUTES, WEEKDAY_LABELS, type Shift } from "@shared/slots";
import { useState, type FormEvent } from "react";
import { isApiError } from "../../api/client";
import { useCreateSchedule, useUpdateSchedule } from "../../api/schedules";
import { Button } from "../../components/Button";
import { Dialog } from "../../components/Dialog";
import { SelectField } from "../../components/SelectField";
import { TextField } from "../../components/TextField";
import { useToast } from "../../components/Toast";
import { AffectedAppointmentsDialog } from "./AffectedAppointmentsDialog";

type Doctor = ScheduleCatalogs["doctors"][number];

export interface ScheduleFormDialogProps {
	doctor: Doctor;
	rooms: Room[];
	/** Programación a modificar; `null` = nueva. */
	schedule: Schedule | null;
	onClose: () => void;
}

/** Horas posibles dentro del turno y del horario de la especialidad. */
function timeOptions(shift: Shift, doctor: Doctor): string[] {
	const from = Math.max(timeToMinute(doctor.specialty.opensAt), shift === "afternoon" ? SHIFT_BOUNDARY_MINUTE : 0);
	const to = Math.min(timeToMinute(doctor.specialty.closesAt), shift === "morning" ? SHIFT_BOUNDARY_MINUTE : 1440);
	const options: string[] = [];
	for (let minute = from; minute <= to; minute += SLOT_MINUTES) options.push(minuteToTime(minute));
	return options;
}

function initialValues(doctor: Doctor, schedule: Schedule | null): ScheduleInput {
	if (schedule) {
		const { doctorId, roomId, weekdays, shift, startTime, endTime, validFrom, validTo } = schedule;
		return { doctorId, roomId, weekdays, shift, startTime, endTime, validFrom, validTo };
	}
	const today = utcToLimaParts(Date.now()).date;
	const shift: Shift = timeToMinute(doctor.specialty.opensAt) < SHIFT_BOUNDARY_MINUTE ? "morning" : "afternoon";
	const options = timeOptions(shift, doctor);
	return {
		doctorId: doctor.id,
		roomId: "",
		weekdays: [],
		shift,
		startTime: options[0] ?? "08:00",
		endTime: options[options.length - 1] ?? "13:00",
		validFrom: today,
		validTo: addLimaDays(today, 90),
	};
}

export function ScheduleFormDialog({ doctor, rooms, schedule, onClose }: ScheduleFormDialogProps) {
	const [values, setValues] = useState<ScheduleInput>(() => initialValues(doctor, schedule));
	const [errors, setErrors] = useState<Record<string, string>>({});
	const [affected, setAffected] = useState<AffectedAppointment[]>();
	const create = useCreateSchedule();
	const update = useUpdateSchedule();
	const toast = useToast();
	const failure = create.error ?? update.error;
	const formId = "form-programacion";
	const times = timeOptions(values.shift, doctor);

	const set = <K extends keyof ScheduleInput>(key: K, value: ScheduleInput[K]) => setValues((current) => ({ ...current, [key]: value }));

	function changeShift(shift: Shift) {
		const options = timeOptions(shift, doctor);
		setValues((current) => ({ ...current, shift, startTime: options[0] ?? "", endTime: options[options.length - 1] ?? "" }));
	}

	function handleSubmit(event: FormEvent<HTMLFormElement>) {
		event.preventDefault();
		void save();
	}

	async function save(confirmation: { confirmedAppointmentIds?: string[]; affectedReason?: string } = {}) {
		const parsed = scheduleInput.safeParse(values);
		if (!parsed.success) {
			setErrors(fieldErrors(parsed.error));
			return;
		}
		setErrors({});
		try {
			if (schedule) {
				await update.mutateAsync({ id: schedule.id, input: { ...parsed.data, ...confirmation, version: schedule.version } });
				toast.show("Programación actualizada.");
			} else {
				const result = await create.mutateAsync(parsed.data);
				toast.show(`Programación guardada: ${result.generatedBlocks} bloques creados.`);
			}
			onClose();
		} catch (error) {
			if (isApiError(error, "APPOINTMENTS_AFFECTED")) setAffected(error.affected);
			else setErrors((error as { fields?: Record<string, string> }).fields ?? {});
		}
	}

	if (affected) {
		return (
			<AffectedAppointmentsDialog
				affected={affected}
				loading={update.isPending}
				error={update.error && update.error.code !== "APPOINTMENTS_AFFECTED" ? update.error.message : null}
				onClose={() => {
					setAffected(undefined);
					update.reset();
				}}
				onConfirm={(confirmedAppointmentIds, affectedReason) => void save({ confirmedAppointmentIds, affectedReason })}
			/>
		);
	}

	return (
		<Dialog
			open
			size="lg"
			title={schedule ? "Modificar programación" : "Nueva programación"}
			description={`${doctor.fullName} · ${doctor.specialty.name} (${doctor.specialty.scheduleInfo})`}
			onClose={onClose}
			footer={
				<>
					<Button variant="secondary" onClick={onClose}>
						Cancelar
					</Button>
					<Button type="submit" form={formId} loading={create.isPending || update.isPending}>
						Guardar programación
					</Button>
				</>
			}
		>
			<form id={formId} noValidate onSubmit={handleSubmit} className="grid gap-4 sm:grid-cols-2">
				<fieldset className="sm:col-span-2" aria-describedby={errors.weekdays ? "dias-error" : undefined}>
					<legend className="mb-1.5 text-sm font-semibold text-texto">Días de atención *</legend>
					<div className="flex flex-wrap gap-2">
						{WEEKDAY_LABELS.slice(0, 6).map((label, index) => {
							const day = index + 1;
							const allowed = doctor.specialty.weekdays.includes(day);
							return (
								<label key={label} className="flex items-center gap-2 rounded-lg bg-superficie-sutil px-3 py-2 text-sm ring-1 ring-texto/15">
									<input
										type="checkbox"
										checked={values.weekdays.includes(day)}
										disabled={!allowed}
										onChange={(event) =>
											set("weekdays", event.target.checked ? [...values.weekdays, day].sort() : values.weekdays.filter((d) => d !== day))
										}
									/>
									{label}
								</label>
							);
						})}
					</div>
					{errors.weekdays && (
						<p id="dias-error" className="mt-1 text-sm font-medium text-rojo-600">
							{errors.weekdays}
						</p>
					)}
				</fieldset>
				<SelectField label="Turno" value={values.shift} error={errors.shift} onChange={(e) => changeShift(e.target.value as Shift)}>
					<option value="morning">{SHIFT_LABELS.morning}</option>
					<option value="afternoon">{SHIFT_LABELS.afternoon}</option>
				</SelectField>
				<SelectField label="Consultorio" required value={values.roomId} error={errors.roomId} onChange={(e) => set("roomId", e.target.value)}>
					<option value="">Selecciona un consultorio</option>
					{rooms.map((room) => (
						<option key={room.id} value={room.id}>
							{room.name}
						</option>
					))}
				</SelectField>
				<SelectField label="Hora de inicio" value={values.startTime} error={errors.startTime} onChange={(e) => set("startTime", e.target.value)}>
					{times.map((time) => (
						<option key={time}>{time}</option>
					))}
				</SelectField>
				<SelectField label="Hora de fin" value={values.endTime} error={errors.endTime} onChange={(e) => set("endTime", e.target.value)}>
					{times.map((time) => (
						<option key={time}>{time}</option>
					))}
				</SelectField>
				<TextField label="Vigente desde" type="date" required value={values.validFrom} error={errors.validFrom} onChange={(e) => set("validFrom", e.target.value)} />
				<TextField label="Vigente hasta" type="date" required value={values.validTo} error={errors.validTo} onChange={(e) => set("validTo", e.target.value)} />
				{errors.doctorId && <p className="text-sm font-medium text-rojo-600 sm:col-span-2">{errors.doctorId}</p>}
				{failure && (
					<p role="alert" className="rounded-lg bg-chip-alerta px-4 py-3 text-sm font-medium text-guinda-800 sm:col-span-2">
						{failure.message}
					</p>
				)}
			</form>
		</Dialog>
	);
}
