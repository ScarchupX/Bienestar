/** Sección 1: constantes vitales opcionales (FR-009). */
import { bmi, VITAL_FIELDS, type VitalKey, type Vitals } from "@shared/clinical";
import { TextField } from "../../components/TextField";
import { Section } from "./Section";

export function VitalsSection({
	value,
	errors,
	onChange,
}: {
	value: Vitals;
	errors: Record<string, string>;
	onChange: (value: Vitals) => void;
}) {
	return (
		<Section number={1} title="Datos del Estudiante y Constantes Vitales">
			<div className="grid grid-cols-2 gap-3 md:grid-cols-4">
				{(Object.keys(VITAL_FIELDS) as VitalKey[]).map((key) => {
					const field = VITAL_FIELDS[key];
					return (
						<TextField
							key={key}
							label={`${field.label} (${field.unit})`}
							type="number"
							inputMode={field.decimals ? "decimal" : "numeric"}
							step={field.decimals ? "0.1" : "1"}
							value={value[key] ?? ""}
							error={errors[`vitals.${key}`]}
							onChange={(event) => onChange({ ...value, [key]: event.target.value === "" ? null : Number(event.target.value) })}
						/>
					);
				})}
			</div>
			<p className="text-sm text-texto-secundario">Índice de masa corporal: {bmi(value.weight, value.height) ?? "—"}</p>
		</Section>
	);
}
