/** Tarjeta del médico: iniciales en lugar de foto (Ley 29733). */
import type { DoctorCardData } from "@shared/appointments";
import { SHIFT_LABELS } from "@shared/slots";
import { Clock, MapPin } from "lucide-react";

export function DoctorCard({ doctor }: { doctor: DoctorCardData }) {
	return (
		<div className="flex gap-3 rounded-lg bg-superficie-sutil p-3 ring-1 ring-texto/10">
			<span aria-hidden="true" className="grid size-12 shrink-0 place-items-center rounded-full bg-chip-rosa font-bold text-guinda-700">
				{doctor.initials}
			</span>
			<div className="min-w-0 text-sm">
				<p className="font-semibold text-texto">Dr(a). {doctor.fullName}</p>
				<p className="text-texto-secundario">CMP {doctor.licenseNumber}</p>
				<p className="mt-1 flex items-center gap-1.5 text-texto-secundario">
					<Clock className="size-3.5 shrink-0" aria-hidden="true" />
					{doctor.shifts.length > 0 ? `Turno ${doctor.shifts.map((shift) => SHIFT_LABELS[shift].replace("Turno ", "")).join(" y ")}` : "Sin turnos programados"}
				</p>
				{doctor.rooms.length > 0 && (
					<p className="flex items-center gap-1.5 text-texto-secundario">
						<MapPin className="size-3.5 shrink-0" aria-hidden="true" />
						{doctor.rooms.join(", ")}
					</p>
				)}
			</div>
		</div>
	);
}
