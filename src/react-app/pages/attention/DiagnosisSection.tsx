/** Sección 4: diagnóstico principal y secundario del catálogo CIE-10 (FR-012). */
import { DIAGNOSIS_TYPE_LABELS, type ClinicalCatalogs, type DiagnosisInput, type DiagnosisType } from "@shared/clinical";
import { CatalogCombobox } from "../../components/CatalogCombobox";
import { SelectField } from "../../components/SelectField";
import { Section } from "./Section";

type Rank = "primaryDiagnosis" | "secondaryDiagnosis";

const LABELS: Record<Rank, { search: string; type: string }> = {
	primaryDiagnosis: { search: "Diagnóstico principal (búsqueda CIE-10)", type: "Tipo de diagnóstico principal" },
	secondaryDiagnosis: { search: "Diagnóstico secundario (opcional)", type: "Tipo de diagnóstico secundario" },
};

export function DiagnosisSection({
	catalog,
	values,
	errors,
	onChange,
}: {
	catalog: ClinicalCatalogs["diagnoses"];
	values: Partial<Record<Rank, DiagnosisInput>>;
	errors: Record<string, string>;
	onChange: (rank: Rank, value: DiagnosisInput) => void;
}) {
	const options = catalog.map((item) => ({ value: item.code, label: `${item.code} - ${item.description}` }));
	return (
		<Section number={4} title="Diagnóstico Médico (CIE-10)">
			{(Object.keys(LABELS) as Rank[]).map((rank) => {
				const value = values[rank] ?? {};
				return (
					<div key={rank} className="grid items-start gap-3 md:grid-cols-[1fr_14rem]">
						<CatalogCombobox
							label={LABELS[rank].search}
							required={rank === "primaryDiagnosis"}
							options={options}
							value={value.code}
							error={errors[`${rank}.code`] ?? errors[rank]}
							onChange={(code) => onChange(rank, { ...value, code })}
						/>
						<SelectField
							label={LABELS[rank].type}
							value={value.type ?? ""}
							error={errors[`${rank}.type`]}
							onChange={(event) => onChange(rank, { ...value, type: (event.target.value || undefined) as DiagnosisType | undefined })}
						>
							<option value="">Elige…</option>
							{Object.entries(DIAGNOSIS_TYPE_LABELS).map(([key, label]) => (
								<option key={key} value={key}>
									{label}
								</option>
							))}
						</SelectField>
					</div>
				);
			})}
		</Section>
	);
}
