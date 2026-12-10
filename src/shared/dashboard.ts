/** Tarjetas del panel administrativo (FR-021). */
export interface AdminDashboard {
	students: number;
	doctors: { active: number; onShiftToday: number };
	/** Citas de hoy sin las canceladas ni las que esperan reprogramación. */
	today: { total: number; attended: number; pending: number };
	pharmacyAlerts: number;
}
