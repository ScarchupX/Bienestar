/** Reprogramación de una cita (CU-07; FR-027, FR-028). Se monta mientras está abierto. */
import type { Appointment, AvailabilityBlock } from "@shared/appointments";
import { addLimaDays, formatDateTime } from "@shared/datetime";
import { penaltyMessage } from "@shared/errors";
import { useState } from "react";
import { useRescheduleAppointment } from "../../api/appointments";
import { useAvailability, useSpecialties } from "../../api/availability";
import { Button } from "../../components/Button";
import { Dialog } from "../../components/Dialog";
import { SelectField } from "../../components/SelectField";
import { SlotGrid, SlotLegend } from "../../components/SlotGrid";
import { useToast } from "../../components/Toast";
import { WeekCalendar } from "../../components/WeekCalendar";
import { firstBookableWeek } from "../../lib/week";

export function RescheduleDialog({ appointment, onClose }: { appointment: Appointment; onClose: () => void }) {
	const [initialWeek] = useState(firstBookableWeek);
	const [doctorId, setDoctorId] = useState("");
	const [weekStart, setWeekStart] = useState(initialWeek);
	const [date, setDate] = useState("");
	const [block, setBlock] = useState<AvailabilityBlock>();
	const specialties = useSpecialties();
	const doctors = specialties.data?.items.find((item) => item.id === appointment.specialty.id)?.doctors ?? [];
	const doctor =
		doctors.find((item) => item.id === doctorId) ?? doctors.find((item) => item.id === appointment.doctor.id) ?? doctors[0];
	const availability = useAvailability(doctor?.id ?? "", weekStart, appointment.id);
	const days = availability.data?.days ?? [];
	const day = days.find((item) => item.date === date) ?? days.find((item) => item.freeCount > 0) ?? days[0];
	const reschedule = useRescheduleAppointment();
	const toast = useToast();
	const { wouldBeLate, blockedByPenalty } = appointment.actions;

	function changeWeek(step: number) {
		setWeekStart(addLimaDays(weekStart, step * 7));
		setDate("");
		setBlock(undefined);
	}

	function submit() {
		if (!block) return;
		reschedule.mutate(
			{ id: appointment.id, input: { blockId: block.id, version: appointment.version, acknowledgeLate: wouldBeLate } },
			{
				onSuccess: () => {
					toast.show(`Cita ${appointment.code} reprogramada.`);
					onClose();
				},
				onError: () => setBlock(undefined),
			},
		);
	}

	return (
		<Dialog
			open
			size="lg"
			title="Reprogramar cita"
			description={`${appointment.code} · ${appointment.specialty.name} · horario ${appointment.status === "reschedule_required" ? "anterior" : "actual"}: ${formatDateTime(appointment.startsAt)}`}
			onClose={onClose}
			footer={
				<>
					<Button variant="secondary" onClick={onClose}>
						Volver
					</Button>
					<Button onClick={submit} loading={reschedule.isPending} disabled={!block || Boolean(blockedByPenalty)}>
						Confirmar nuevo horario
					</Button>
				</>
			}
		>
			<div className="space-y-4">
				{blockedByPenalty && (
					<p role="alert" className="rounded-lg bg-chip-alerta px-3 py-2 text-sm text-guinda-800">
						{penaltyMessage(blockedByPenalty.endsAt, blockedByPenalty.reason)}
					</p>
				)}
				{wouldBeLate && (
					<p className="rounded-lg bg-advertencia-fondo px-3 py-2 text-sm text-advertencia-texto">
						Faltan menos de 24 horas para tu horario actual: se registrará como cambio tardío.
					</p>
				)}
				{reschedule.isError && (
					<p role="alert" className="rounded-lg bg-chip-alerta px-3 py-2 text-sm text-guinda-800">
						{reschedule.error.message}
					</p>
				)}
				<SelectField
					label="Médico de la especialidad"
					value={doctor?.id ?? ""}
					onChange={(event) => {
						setDoctorId(event.target.value);
						setDate("");
						setBlock(undefined);
					}}
				>
					{doctors.map((item) => (
						<option key={item.id} value={item.id}>
							{item.fullName}
						</option>
					))}
				</SelectField>
				{availability.data && (
					<>
						<WeekCalendar
							weekStart={weekStart}
							days={days}
							selected={day?.date}
							onSelect={(value) => {
								setDate(value);
								setBlock(undefined);
							}}
							onPrevious={() => changeWeek(-1)}
							onNext={() => changeWeek(1)}
							previousDisabled={weekStart <= initialWeek}
						/>
						<SlotLegend />
						{day && day.blocks.length > 0 ? (
							<SlotGrid blocks={day.blocks} selectedId={block?.id} onSelect={setBlock} />
						) : (
							<p className="text-sm text-texto-secundario">No hay horarios disponibles este día.</p>
						)}
					</>
				)}
			</div>
		</Dialog>
	);
}
