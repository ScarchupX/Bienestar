/** Historial de un paciente (CU-13; FR-027). */
import type { Antecedents } from "@shared/clinical";
import { ArrowLeft } from "lucide-react";
import { useState } from "react";
import { Link, useParams } from "react-router";
import { AddendumForm } from "../components/AddendumForm";
import { AntecedentsDialog } from "../components/AntecedentsDialog";
import { Button } from "../components/Button";
import { PatientRecordView } from "../components/PatientRecordView";

export function PatientRecordPage() {
	const { studentId = "" } = useParams();
	// Copia de lo que se veía al abrir: una recarga no cambia la versión que se está editando.
	const [editing, setEditing] = useState<Antecedents | null>(null);
	return (
		<div className="mx-auto max-w-5xl space-y-4">
			<Link to="/historial" className="inline-flex items-center gap-2 font-semibold text-guinda-700 underline">
				<ArrowLeft className="size-4" aria-hidden="true" />
				Volver a mis pacientes
			</Link>
			<h1 className="font-serif text-3xl font-bold text-texto">Historial Clínico del paciente</h1>
			<PatientRecordView
				key={studentId}
				studentId={studentId}
				cardAction={(record) => (
					<Button variant="secondary" onClick={() => setEditing(record.antecedents)}>
						Editar antecedentes
					</Button>
				)}
				consultationFooter={(consultation) =>
					consultation.actions.canAddAddendum && <AddendumForm consultationId={consultation.id} />
				}
			/>
			{editing && <AntecedentsDialog studentId={studentId} antecedents={editing} onClose={() => setEditing(null)} />}
		</div>
	);
}
