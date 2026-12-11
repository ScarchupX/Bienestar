/** Paso 1: especialidad, médico y lugar de atención (CU-04; FR-002, FR-002a). */
import type { DoctorCardData, SpecialtyWithDoctors } from "@shared/appointments";
import { CalendarX } from "lucide-react";
import { DoctorCard } from "../../components/DoctorCard";
import { EmptyState } from "../../components/EmptyState";
import { SelectField } from "../../components/SelectField";

export function CriteriaStep({
	specialties,
	specialty,
	doctor,
	onSpecialtyChange,
	onDoctorChange,
}: {
	specialties: SpecialtyWithDoctors[];
	specialty: SpecialtyWithDoctors | undefined;
	doctor: DoctorCardData | undefined;
	onSpecialtyChange: (id: string) => void;
	onDoctorChange: (id: string) => void;
}) {
	return (
		<div className="space-y-3 rounded-card bg-superficie p-5 shadow-card">
			<div className="grid gap-3 md:grid-cols-3">
				<SelectField
					label="Especialidad Médica"
					value={specialty?.id ?? ""}
					onChange={(event) => onSpecialtyChange(event.target.value)}
				>
					<option value="">Elige una especialidad</option>
					{specialties.map((item) => (
						<option key={item.id} value={item.id}>
							{item.name}
						</option>
					))}
				</SelectField>
				<SelectField
					label="Médico Responsable"
					value={doctor?.id ?? ""}
					disabled={!specialty?.doctors.length}
					onChange={(event) => onDoctorChange(event.target.value)}
				>
					<option value="">Elige un médico</option>
					{specialty?.doctors.map((item) => (
						<option key={item.id} value={item.id}>
							{item.fullName}
						</option>
					))}
				</SelectField>
				<SelectField label="Modalidad y Lugar" value="presencial" disabled>
					<option value="presencial">Presencial{doctor?.rooms[0] ? ` — ${doctor.rooms[0]}` : ""}</option>
				</SelectField>
			</div>
			{specialty && specialty.doctors.length === 0 && (
				<EmptyState
					icon={<CalendarX className="size-8" />}
					title="No hay horarios disponibles"
					description="Esta especialidad todavía no tiene médicos programados."
				/>
			)}
			{doctor && <DoctorCard doctor={doctor} />}
		</div>
	);
}
