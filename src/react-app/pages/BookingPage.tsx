/** Horarios disponibles y reserva, un paso a la vez (CU-04, CU-05; prototipo 01-horarios-reserva). */
import { URGENCY_NOTICE, type Appointment, type AvailabilityBlock } from "@shared/appointments";
import { addLimaDays, formatDate, formatLongDate, formatTime, utcToLimaParts } from "@shared/datetime";
import { penaltyMessage } from "@shared/errors";
import { CalendarCheck, Siren } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Link } from "react-router";
import { useBookAppointment } from "../api/appointments";
import { useAvailability, useSpecialties } from "../api/availability";
import { isApiError } from "../api/client";
import { Button } from "../components/Button";
import { Stepper } from "../components/Stepper";
import { firstBookableWeek } from "../lib/week";
import { CriteriaStep } from "./booking/CriteriaStep";
import { ScheduleStep } from "./booking/ScheduleStep";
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
	// Solo en memoria: al recargar o salir se empieza de nuevo en el paso 1 (FR-003a).
	const [step, setStep] = useState(1);
	const [missing, setMissing] = useState("");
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
	const specialty = bookable.find((item) => item.id === specialtyId);
	const doctor = specialty?.doctors.find((item) => item.id === doctorId);
	const availability = useAvailability(doctor?.id ?? "", weekStart);
	const penalty = availability.data?.penalty;
	const conflict = isApiError(booking.error) ? booking.error.appointment : undefined;

	const heading = useRef<HTMLHeadingElement>(null);
	const moved = useRef(false);
	useEffect(() => {
		if (moved.current) heading.current?.focus();
	}, [step]);

	function goTo(target: number) {
		moved.current = true;
		setMissing("");
		setStep(target);
	}

	function advance() {
		if (step === 1 && !specialty) return setMissing("Elige una especialidad.");
		if (step === 1 && !doctor) {
			return setMissing(
				specialty?.doctors.length ? "Elige un médico." : "Elige una especialidad con médicos programados.",
			);
		}
		if (step === 2 && !block) return setMissing("Elige un horario para continuar.");
		goTo(step + 1);
	}

	/** Cambiar de especialidad o médico descarta fecha y bloque, no el motivo (FR-019). */
	function resetSlot() {
		setDate("");
		setBlock(undefined);
		setMissing("");
		booking.reset();
	}

	function clear() {
		setBlock(undefined);
		setReason("");
		setAccepted(false);
		booking.reset();
		goTo(2);
	}

	function restart() {
		resetSlot();
		setSpecialtyId("");
		setDoctorId("");
		setWeekStart(initialWeek);
		setReason("");
		setAccepted(false);
		goTo(1);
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
					goTo(2);
				},
			},
		);
	}

	return (
		<div className="mx-auto max-w-4xl space-y-5">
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
					[specialty?.name, doctor?.fullName].filter(Boolean).join(" • ") || "Elige especialidad y médico",
					block ? `${formatDate(block.startsAt)} • ${formatTime(block.startsAt)}` : "Elige un horario",
					booking.isSuccess ? "Cita registrada" : "Ticket imprimible",
				]}
				current={step}
			/>

			{specialties.isError && <Alert message={specialties.error.message} />}
			{penalty && !booking.isSuccess && <Alert message={penaltyMessage(penalty.endsAt, penalty.reason)} />}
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
				<Success appointment={booking.data} onAgain={restart} />
			) : (
				<>
					<h2 ref={heading} tabIndex={-1} className="font-serif text-xl font-bold text-texto">
						Paso {step} de 3: {STEPS[step - 1]}
					</h2>
					{step === 1 && (
						<CriteriaStep
							specialties={bookable}
							specialty={specialty}
							doctor={doctor}
							onSpecialtyChange={(id) => {
								setSpecialtyId(id);
								setDoctorId("");
								resetSlot();
							}}
							onDoctorChange={(id) => {
								setDoctorId(id);
								resetSlot();
							}}
						/>
					)}
					{step === 2 && (
						<ScheduleStep
							availability={availability}
							weekStart={weekStart}
							firstWeek={initialWeek}
							date={date}
							block={block}
							onWeekChange={(weeks) => {
								setWeekStart(addLimaDays(weekStart, weeks * 7));
								setDate("");
							}}
							onDateChange={setDate}
							onBlockChange={(selected) => {
								setBlock(selected);
								setMissing("");
								booking.reset();
							}}
						/>
					)}
					{step === 3 && (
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
					)}
					{missing && <Alert message={missing} />}
					<div className="flex flex-wrap justify-between gap-3">
						{step > 1 && (
							<Button
								variant="secondary"
								onClick={() => {
									booking.reset();
									goTo(step - 1);
								}}
							>
								Atrás
							</Button>
						)}
						{step < 3 && (
							<Button className="ml-auto" onClick={advance}>
								Continuar
							</Button>
						)}
					</div>
				</>
			)}

			<p className="flex gap-3 rounded-card bg-advertencia-fondo p-4 text-sm font-medium text-advertencia-texto">
				<Siren className="size-5 shrink-0" aria-hidden="true" />
				{URGENCY_NOTICE}
			</p>
		</div>
	);
}
