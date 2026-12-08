/** `/historial`: el estudiante ve su expediente; el médico busca a sus pacientes (FR-032). */
import { useSession } from "../api/session";
import { ClinicalRecordPage } from "./ClinicalRecordPage";
import { PatientSearchPage } from "./PatientSearchPage";

export function HistoryPage() {
	return useSession().data?.user.role === "doctor" ? <PatientSearchPage /> : <ClinicalRecordPage tab="consultations" />;
}
