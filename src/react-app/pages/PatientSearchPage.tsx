/** Historial Clínico del médico: buscar entre sus pacientes (FR-028). */
import { Search } from "lucide-react";
import { useEffect, useState } from "react";
import { Link } from "react-router";
import { usePatientSearch } from "../api/patients";
import { EmptyState } from "../components/EmptyState";
import { TextField } from "../components/TextField";

const DELAY_MS = 300;

export function PatientSearchPage() {
	const [text, setText] = useState("");
	const [term, setTerm] = useState("");
	// Consulta solo cuando se deja de escribir.
	useEffect(() => {
		const timer = window.setTimeout(() => setTerm(text.trim()), DELAY_MS);
		return () => window.clearTimeout(timer);
	}, [text]);
	const search = usePatientSearch(term);

	return (
		<div className="mx-auto max-w-4xl space-y-4">
			<header>
				<h1 className="font-serif text-3xl font-bold text-texto">Historial Clínico</h1>
				<p className="mt-1 text-sm text-texto-secundario">Busca entre tus pacientes. Cada historial que abras queda registrado.</p>
			</header>
			<TextField
				label="Nombre, apellidos o código de estudiante"
				type="search"
				maxLength={60}
				value={text}
				leadingIcon={<Search className="size-4" />}
				onChange={(event) => setText(event.target.value)}
			/>
			{search.isError && (
				<p role="alert" className="rounded-lg bg-chip-alerta px-4 py-3 text-sm text-guinda-800">
					{search.error.message}
				</p>
			)}
			{search.data?.items.length === 0 && (
				<div className="rounded-card bg-superficie shadow-card">
					<EmptyState title="No hay pacientes que coincidan" description="Aparecen quienes atendiste o tienen cita contigo." />
				</div>
			)}
			<ul className="space-y-2">
				{search.data?.items.map((patient) => (
					<li key={patient.id}>
						<Link to={`/historial/${patient.id}`} className="block rounded-card bg-superficie p-4 shadow-card hover:bg-superficie-sutil">
							<span className="block font-semibold text-texto">{patient.fullName}</span>
							<span className="block text-sm text-texto-secundario">
								Código {patient.studentCode} · {patient.school} · {patient.recordNumber}
							</span>
						</Link>
					</li>
				))}
			</ul>
		</div>
	);
}
