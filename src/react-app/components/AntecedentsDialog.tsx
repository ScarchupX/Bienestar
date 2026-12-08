/** Edición de los antecedentes de un paciente (FR-025, FR-026). */
import { BLOOD_TYPES, NOT_RECORDED, RISK_LABELS, VACCINATION_LABELS, type Antecedents } from "@shared/clinical";
import { antecedentSchema } from "@shared/schemas/clinical";
import { fieldErrors } from "@shared/schemas/common";
import { useState } from "react";
import { useUpdateAntecedents } from "../api/patients";
import { Button } from "./Button";
import { Dialog } from "./Dialog";
import { SelectField } from "./SelectField";
import { TextAreaField } from "./TextAreaField";
import { TextField } from "./TextField";
import { useToast } from "./Toast";

const options = (values: [string, string][]) => [
	<option key="" value="">
		{NOT_RECORDED}
	</option>,
	...values.map(([value, label]) => (
		<option key={value} value={value}>
			{label}
		</option>
	)),
];

export function AntecedentsDialog({ studentId, antecedents, onClose }: { studentId: string; antecedents: Antecedents; onClose: () => void }) {
	// La versión es la que se vio al abrir: si otro médico guardó antes, el servidor lo rechaza.
	const [values, setValues] = useState(() => ({
		bloodType: antecedents.bloodType ?? "",
		allergies: antecedents.allergies ?? "",
		clinicalRisk: antecedents.clinicalRisk ?? "",
		riskNote: antecedents.riskNote ?? "",
		vaccination: antecedents.vaccination ?? "",
		vaccinationNote: antecedents.vaccinationNote ?? "",
		version: antecedents.version,
	}));
	const [errors, setErrors] = useState<Record<string, string>>({});
	const update = useUpdateAntecedents(studentId);
	const toast = useToast();

	const field = (key: Exclude<keyof typeof values, "version">) => ({
		value: values[key],
		error: errors[key],
		onChange: (event: { target: { value: string } }) => setValues({ ...values, [key]: event.target.value }),
	});

	function submit() {
		const parsed = antecedentSchema.safeParse({
			...values,
			bloodType: values.bloodType || null,
			clinicalRisk: values.clinicalRisk || null,
			vaccination: values.vaccination || null,
		});
		if (!parsed.success) {
			setErrors(fieldErrors(parsed.error));
			return;
		}
		setErrors({});
		update.mutate(parsed.data, {
			onSuccess: () => {
				toast.show("Antecedentes actualizados.");
				onClose();
			},
		});
	}

	return (
		<Dialog
			open
			size="lg"
			title="Antecedentes del paciente"
			description="Cada cambio queda registrado con tu nombre y la fecha."
			onClose={onClose}
			footer={
				<>
					<Button variant="secondary" onClick={onClose}>
						Volver
					</Button>
					<Button loading={update.isPending} onClick={submit}>
						Guardar
					</Button>
				</>
			}
		>
			<div className="space-y-3">
				<SelectField label="Grupo sanguíneo" {...field("bloodType")}>
					{options(BLOOD_TYPES.map((type) => [type, type]))}
				</SelectField>
				<TextAreaField label="Alergias" maxLength={500} {...field("allergies")} />
				<SelectField label="Riesgo clínico" {...field("clinicalRisk")}>
					{options(Object.entries(RISK_LABELS))}
				</SelectField>
				<TextField label="Nota del riesgo" maxLength={200} {...field("riskNote")} />
				<SelectField label="Vacunación" {...field("vaccination")}>
					{options(Object.entries(VACCINATION_LABELS))}
				</SelectField>
				<TextField label="Nota de vacunación" maxLength={200} {...field("vaccinationNote")} />
				{update.isError && (
					<p role="alert" className="rounded-lg bg-chip-alerta px-3 py-2 text-sm text-guinda-800">
						{update.error.message}
					</p>
				)}
			</div>
		</Dialog>
	);
}
