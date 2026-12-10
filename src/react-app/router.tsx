/** Rutas de la SPA (FR-005, FR-011, FR-012). Las páginas pendientes se reemplazan en cada historia. */
import { createBrowserRouter, Navigate, redirect, type LoaderFunctionArgs, type RouteObject } from "react-router";
import { ApiError } from "./api/client";
import { queryClient } from "./api/queryClient";
import { sessionQuery } from "./api/session";
import { ProtectedLayout, type RouteHandle } from "./layout/ProtectedLayout";
import { AdminPanelPage } from "./pages/AdminPanelPage";
import { AgendaPage } from "./pages/AgendaPage";
import { AppointmentDetailPage } from "./pages/AppointmentDetailPage";
import { AppointmentsPage } from "./pages/AppointmentsPage";
import { AttentionPage } from "./pages/AttentionPage";
import { BookingPage } from "./pages/BookingPage";
import { ClinicalRecordPage } from "./pages/ClinicalRecordPage";
import { ConsultationPage } from "./pages/ConsultationPage";
import { ForgotPasswordPage } from "./pages/ForgotPasswordPage";
import { HistoryPage } from "./pages/HistoryPage";
import { HomePage } from "./pages/HomePage";
import { LoginPage } from "./pages/LoginPage";
import { NotFoundPage } from "./pages/NotFoundPage";
import { PatientRecordPage } from "./pages/PatientRecordPage";
import { CertificatePrintPage } from "./pages/print/CertificatePrintPage";
import { PrescriptionPrintPage } from "./pages/print/PrescriptionPrintPage";
import { ReportPrintPage } from "./pages/print/ReportPrintPage";
import { ProfilePage } from "./pages/ProfilePage";
import { SetPasswordPage } from "./pages/SetPasswordPage";
import { TicketPage } from "./pages/TicketPage";

/** Ruta de login con la página pedida en `next` (y el aviso, si la sesión terminó por estado). */
export function loginPathFor(url: URL, aviso?: string): string {
	const params = new URLSearchParams();
	const next = `${url.pathname}${url.search}`;
	if (next !== "/" && next !== "/inicio") params.set("next", next);
	if (aviso) params.set("aviso", aviso);
	const query = params.toString();
	return query ? `/login?${query}` : "/login";
}

/** Sin sesión válida redirige al login conservando la ruta pedida (FR-005, CHK008). */
export async function protectedLoader({ request }: LoaderFunctionArgs) {
	try {
		return await queryClient.ensureQueryData(sessionQuery);
	} catch (error) {
		if (error instanceof ApiError && (error.status === 401 || error.status === 403)) {
			queryClient.clear();
			const aviso = error.code === "UNAUTHENTICATED" ? undefined : error.code;
			throw redirect(loginPathFor(new URL(request.url), aviso));
		}
		throw error;
	}
}

/** Si ya hay sesión, el login y la raíz llevan a la página de inicio. */
async function publicLoader() {
	const session = queryClient.getQueryData(sessionQuery.queryKey);
	return session ? redirect(session.homePath) : null;
}

const handle = (value: RouteHandle) => value;

export const routes: RouteObject[] = [
	{ path: "/login", element: <LoginPage />, loader: publicLoader },
	{ path: "/recuperar", element: <ForgotPasswordPage /> },
	{ path: "/activar", element: <SetPasswordPage mode="activation" /> },
	{ path: "/restablecer", element: <SetPasswordPage mode="reset" /> },
	{
		id: "protected",
		element: <ProtectedLayout />,
		loader: protectedLoader,
		shouldRevalidate: () => false,
		children: [
			{ path: "/", element: <Navigate to="/inicio" replace /> },
			{ path: "/inicio", element: <HomePage />, handle: handle({ crumb: "Inicio" }) },
			{ path: "/perfil", element: <ProfilePage />, handle: handle({ crumb: "Mi Perfil" }) },
			{
				path: "/admin",
				element: <AdminPanelPage />,
				handle: handle({ crumb: "Panel Administrativo", roles: ["admin"] }),
			},
			{
				path: "/imprimir/reporte/:kind",
				element: <ReportPrintPage />,
				handle: handle({ crumb: "Reporte", roles: ["admin"] }),
			},
			{
				path: "/horarios",
				element: <BookingPage />,
				handle: handle({ crumb: "Horarios Disponibles", roles: ["student"] }),
			},
			{
				path: "/horarios/ticket/:id",
				element: <TicketPage />,
				handle: handle({ crumb: "Ticket de cita", roles: ["student"] }),
			},
			{ path: "/citas", element: <AppointmentsPage />, handle: handle({ crumb: "Mis Citas", roles: ["student"] }) },
			{
				path: "/citas/:id",
				element: <AppointmentDetailPage />,
				handle: handle({ crumb: "Detalle de cita", roles: ["student"] }),
			},
			{ path: "/agenda", element: <AgendaPage />, handle: handle({ crumb: "Agenda de Citas", roles: ["doctor"] }) },
			{
				path: "/agenda/atencion/:appointmentId",
				element: <AttentionPage />,
				handle: handle({ crumb: "Registro de Atención", roles: ["doctor"] }),
			},
			{
				path: "/imprimir/descanso/:id",
				element: <CertificatePrintPage />,
				handle: handle({ crumb: "Constancia de descanso", roles: ["doctor", "student"] }),
			},
			{ path: "/agenda/consultas/:id", element: <ConsultationPage />, handle: handle({ crumb: "Consulta", roles: ["doctor"] }) },
			{
				path: "/imprimir/receta/:id",
				element: <PrescriptionPrintPage />,
				handle: handle({ crumb: "Receta", roles: ["doctor", "student"] }),
			},
			{
				path: "/historial",
				element: <HistoryPage />,
				handle: handle({ crumb: "Historial Clínico", roles: ["student", "doctor"] }),
			},
			{
				path: "/historial/:studentId",
				element: <PatientRecordPage />,
				handle: handle({ crumb: "Historial del paciente", roles: ["doctor"] }),
			},
			{
				path: "/recetas",
				element: <ClinicalRecordPage tab="prescriptions" />,
				handle: handle({ crumb: "Recetas Médicas", roles: ["student"] }),
			},
			{ path: "*", element: <NotFoundPage />, handle: handle({ crumb: "Página no encontrada" }) },
		],
	},
];

export const router = createBrowserRouter(routes);
