/** Horarios disponibles y reserva (CU-04, CU-05; prototipo 01-horarios-reserva). */
import { URGENCY_NOTICE, type Appointment, type AvailabilityBlock } from "@shared/appointments";
import {
	addLimaDays,
	formatDate,
	formatLongDate,
	formatTime,
	limaToUtc,
	utcToLimaParts,
} from "@shared/datetime";
import { penaltyMessage } from "@shared/errors";
import { CalendarCheck, CalendarX, Siren } from "lucide-react";
import { useState } from "react";
import { Link } from "react-router";
import { useBookAppointment } from "../api/appointments";
import { useAvailability, useSpecialties } from "../api/availability";
import { isApiError } from "../api/client";
import { Button } from "../components/Button";
import { DoctorCard } from "../components/DoctorCard";
import { EmptyState } from "../components/EmptyState";
import { SelectField } from "../components/SelectField";
import { SlotGrid, SlotLegend } from "../components/SlotGrid";
import { Stepper } from "../components/Stepper";
import { WeekCalendar } from "../components/WeekCalendar";
import { firstBookableWeek } from "../lib/week";
import { SummaryPanel } from "./booking/SummaryPanel";

const STEPS = ["Especialidad & Médico", "Fecha & Horario", "Confirmación & Ticket"];

/** El horario elegido ya no sirve: hay que elegir otro. */
const SLOT_ERRORS = ["SLOT_TAKEN", "SLOT_UNAVAILABLE", "APPOINTMENT_OVERLAP"];

function Success({ appointment, onAgain }: { appointment: Appointment; onAgain: () => void }) {
	return (
		<section
			aria-labelledby="reserva-lista"
			className="rounded-card bg-exito-fondo p-6 text-center text-exito-texto shadow-card"
		>
			<CalendarCheck className="mx-auto size-10" aria-hidden="true" />
			<h2 id="reserva-lista" className="mt-2 font-serif text-2xl font-bold">
				¡Cita reservada!
			</h2>
			<p className="mt-1">
				Te esperamos el {formatLongDate(appointment.startsAt)} a las{" "}
				{formatTime(appointment.startsAt)}.
			</p>
			<p className="mt-3 text-sm">Código de cita</p>
			<p className="font-serif text-3xl font-bold">{appointment.code}</p>
			<div className="mt-4 flex flex-wrap items-center justify-center gap-3">
				<Link
					to={`/horarios/ticket/${appointment.id}`}
					className="rounded-lg bg-guinda-700 px-4 py-2.5 font-semibold text-blanco hover:bg-guinda-900"
				>
					Ver ticket e imprimir
				</Link>
				<Button variant="secondary" onClick={onAgain}>
					Hacer otra reserva
				</Button>
			</div>
		</section>
	);
}

function Alert({ message }: { message: string }) {
	return (
		<p role="alert" className="rounded-lg bg-chip-alerta px-4 py-3 text-sm text-guinda-800">
			{message}
		</p>
	);
}

export function BookingPage() {
	const [initialWeek] = useState(firstBookableWeek);
	const [specialtyId, setSpecialtyId] = useState("");
	const [doctorId, setDoctorId] = useState("");
	const [weekStart, setWeekStart] = useState(initialWeek);
	const [date, setDate] = useState("");
	const [block, setBlock] = useState<AvailabilityBlock>();
	const [reason, setReason] = useState("");
	const [accepted, setAccepted] = useState(false);
	const booking = useBookAppointment();

	const specialties = useSpecialties();
	const bookable = (specialties.data?.items ?? []).filter((item) => item.bookable);
	const specialty =
		bookable.find((item) => item.id === specialtyId) ??
		bookable.find((item) => item.doctors.length > 0) ??
		bookable[0];
	const doctor = specialty?.doctors.find((item) => item.id === doctorId) ?? specialty?.doctors[0];

	const availability = useAvailability(doctor?.id ?? "", weekStart);
	const days = availability.data?.days ?? [];
	const blockDate = block ? utcToLimaParts(block.startsAt).date : "";
	const day =
		days.find((item) => item.date === date) ??
		days.find((item) => item.date === blockDate) ??
		days.find((item) => item.freeCount > 0) ??
		days[0];
	const hasSchedule = days.some((item) => item.blocks.length > 0);

	function changeWeek(step: number) {
		setWeekStart(addLimaDays(weekStart, step * 7));
		setDate("");
	}

	/** Cambiar de especialidad o médico descarta fecha y bloque, no el motivo (FR-019). */
	function resetSlot() {
		setDate("");
		setBlock(undefined);
		booking.reset();
	}

	function clear() {
		resetSlot();
		setReason("");
		setAccepted(false);
	}

	function confirm() {
		if (!block) return;
		booking.mutate(
			{ blockId: block.id, reason: reason.trim() || null, acceptRules: true },
			{
				onError: (error) => {
					if (!isApiError(error) || !SLOT_ERRORS.includes(error.code)) return;
					setDate(utcToLimaParts(block.startsAt).date);
					setBlock(undefined);
				},
			},
		);
	}

	const penalty = availability.data?.penalty;
	const conflict = isApiError(booking.error) ? booking.error.appointment : undefined;

	return (
		<div className="mx-auto max-w-6xl space-y-5">
			<header className="rounded-card bg-superficie p-5 shadow-card sm:p-6">
				<p className="text-xs font-semibold tracking-wider text-guinda-700 uppercase">
					Dirección de Bienestar Universitario • Área de Salud
				</p>
				<div className="mt-1 flex flex-wrap items-start justify-between gap-3">
					<div>
						<h1 className="font-serif text-2xl font-bold text-texto sm:text-3xl">
							Reserva y Programación de Cita Médica
						</h1>
						<p className="mt-1 text-sm text-texto-secundario">
							Seleccione la especialidad requerida, verifique la agenda del médico y confirme su
							turno presencial.
						</p>
					</div>
					<span className="rounded-md bg-exito-fondo px-3 py-1 text-sm font-semibold text-exito-texto">
						Atención Gratuita
					</span>
				</div>
			</header>

			<Stepper
				label="Pasos de la reserva"
				steps={STEPS}
				details={[
					[specialty?.name, doctor?.fullName].filter(Boolean).join(" • "),
					block
						? `${formatDate(block.startsAt)} • ${formatTime(block.startsAt)}`
						: "Elige un horario",
					booking.isSuccess ? "Cita registrada" : "Ticket imprimible",
				]}
				current={booking.isSuccess ? 3 : 2}
			/>

			{specialties.isError && <Alert message={specialties.error.message} />}
			{penalty && !booking.isSuccess && (
				<Alert message={penaltyMessage(penalty.endsAt, penalty.reason)} />
			)}
			{booking.isError && (
				<div role="alert" className="rounded-lg bg-chip-alerta px-4 py-3 text-sm text-guinda-800">
					{booking.error.message}
					{conflict && (
						<>
							{" "}
							<Link to={`/citas/${conflict.id}`} className="font-semibold underline">
								Ver la cita {conflict.code} ({conflict.specialty})
							</Link>
						</>
					)}
				</div>
			)}

			{booking.isSuccess ? (
				<Success appointment={booking.data} onAgain={clear} />
			) : (
				<div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_20rem]">
					<div className="min-w-0 space-y-5">
						<section
							aria-labelledby="criterios"
							className="space-y-3 rounded-card bg-superficie p-5 shadow-card"
						>
							<h2 id="criterios" className="font-serif text-lg font-bold text-texto">
								Criterios de Atención
							</h2>
							<div className="grid gap-3 md:grid-cols-3">
								<SelectField
									label="Especialidad Médica"
									value={specialty?.id ?? ""}
									onChange={(event) => {
										setSpecialtyId(event.target.value);
										setDoctorId("");
										resetSlot();
									}}
								>
									{bookable.map((item) => (
										<option key={item.id} value={item.id}>
											{item.name}
										</option>
									))}
								</SelectField>
								<SelectField
									label="Médico Responsable"
									value={doctor?.id ?? ""}
									disabled={!doctor}
									onChange={(event) => {
										setDoctorId(event.target.value);
										resetSlot();
									}}
								>
									{!doctor && <option value="">Sin médicos disponibles</option>}
									{specialty?.doctors.map((item) => (
										<option key={item.id} value={item.id}>
											{item.fullName}
										</option>
									))}
								</SelectField>
								<SelectField label="Modalidad y Lugar" value="presencial" disabled>
									<option value="presencial">
										Presencial{doctor?.rooms[0] ? ` — ${doctor.rooms[0]}` : ""}
									</option>
								</SelectField>
							</div>
							{doctor && <DoctorCard doctor={doctor} />}
						</section>

						{availability.isError && <Alert message={availability.error.message} />}
						{availability.data && (
							<div role="group" aria-label="Cupos del mes" className="grid grid-cols-2 gap-3">
								<div className="rounded-card bg-superficie p-4 shadow-card">
									<p className="text-sm text-texto-secundario">Disponibles</p>
									<p className="text-xs text-texto-secundario">En el mes mostrado</p>
									<p className="font-serif text-2xl font-bold text-exito-texto">
										{availability.data.month.available}
									</p>
								</div>
								<div className="rounded-card bg-superficie p-4 shadow-card">
									<p className="text-sm text-texto-secundario">Ocupados</p>
									<p className="text-xs text-texto-secundario">En el mes mostrado</p>
									<p className="font-serif text-2xl font-bold text-guinda-700">
										{availability.data.month.occupied}
									</p>
								</div>
							</div>
						)}

						<div className="space-y-5 rounded-card bg-superficie p-5 shadow-card">
							{specialties.data && !doctor ? (
								<EmptyState
									icon={<CalendarX className="size-8" />}
									title="No hay horarios disponibles"
									description="Esta especialidad todavía no tiene médicos programados."
								/>
							) : !availability.data ? (
								<p role="status" className="text-sm text-texto-secundario">
									Cargando horarios…
								</p>
							) : (
								<>
									<WeekCalendar
										weekStart={weekStart}
										days={days}
										selected={day?.date}
										onSelect={setDate}
										onPrevious={() => changeWeek(-1)}
										onNext={() => changeWeek(1)}
										previousDisabled={weekStart <= initialWeek}
									/>
									{!hasSchedule ? (
										<EmptyState
											icon={<CalendarX className="size-8" />}
											title="No hay horarios disponibles"
											description="No hay programación para esta semana. Prueba con otra semana o con otro médico."
										/>
									) : (
										day && (
											<section aria-labelledby="horarios-dia" className="space-y-3">
												<div className="flex flex-wrap items-end justify-between gap-2">
													<div>
														<h2
															id="horarios-dia"
															className="font-serif text-lg font-bold text-texto"
														>
															Horarios para {formatLongDate(limaToUtc(day.date, 720))}
														</h2>
														<p className="text-sm text-texto-secundario">
															Franjas de 30 minutos en hora de Lima.
														</p>
													</div>
													<SlotLegend />
												</div>
												{day.blocks.length === 0 ? (
													<p className="text-sm text-texto-secundario">No hay atención este día.</p>
												) : (
													<SlotGrid
														blocks={day.blocks}
														selectedId={block?.id}
														onSelect={(selected) => {
															setBlock(selected);
															booking.reset();
														}}
													/>
												)}
											</section>
										)
									)}
								</>
							)}
							<p className="rounded-lg bg-superficie-sutil p-3 text-sm text-texto-secundario">
								La tolerancia de llegada es de 10 minutos. Preséntate con tu carné universitario y
								tu DNI.
							</p>
						</div>
					</div>

					<div className="space-y-5">
						<SummaryPanel
							specialty={specialty?.name}
							doctor={doctor}
							block={block}
							reason={reason}
							onReasonChange={setReason}
							accepted={accepted}
							onAcceptedChange={setAccepted}
							onConfirm={confirm}
							onClear={clear}
							submitting={booking.isPending}
							blocked={Boolean(penalty)}
						/>
						<p className="flex gap-3 rounded-card bg-advertencia-fondo p-4 text-sm font-medium text-advertencia-texto">
							<Siren className="size-5 shrink-0" aria-hidden="true" />
							{URGENCY_NOTICE}
						</p>
					</div>
				</div>
			)}
		</div>
	);
}
