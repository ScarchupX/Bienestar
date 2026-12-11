import { Hono } from "hono";
import { HTTPException } from "hono/http-exception";
import { secureHeaders } from "hono/secure-headers";
import { AppError, errorResponse } from "./errors";
import { ConfigError, getConfig, type AppEnv } from "./env";
import { logError } from "./lib/safe-log";
import { adminCatalogRoutes } from "./routes/admin-catalogs";
import { adminOutboxRoutes } from "./routes/admin-outbox";
import { adminPenaltyRoutes } from "./routes/admin-penalties";
import { adminPharmacyRoutes } from "./routes/admin-pharmacy";
import { adminReportRoutes } from "./routes/admin-reports";
import { adminScheduleRoutes } from "./routes/admin-schedules";
import { adminUserRoutes } from "./routes/admin-users";
import { authRoutes } from "./routes/auth";
import { meAppointmentRoutes } from "./routes/me-appointments";
import { meAssistantRoutes } from "./routes/me-assistant";
import { availabilityRoutes } from "./routes/availability";
import { demoRoutes } from "./routes/demo";
import { doctorAgendaRoutes } from "./routes/doctor-agenda";
import { doctorConsultationRoutes } from "./routes/doctor-consultations";
import { doctorPatientRoutes } from "./routes/doctor-patients";
import { doctorPrescriptionRoutes } from "./routes/doctor-prescriptions";
import { healthRoutes } from "./routes/health";
import { linkRoutes } from "./routes/links";
import { meClinicalRoutes } from "./routes/me-clinical";
import { meNotificationRoutes } from "./routes/me-notifications";
import { meRoutes } from "./routes/me";

const UNSAFE_METHODS = new Set(["POST", "PUT", "PATCH", "DELETE"]);

/**
 * Crea la app Hono de la API (`/api/v1`): configuración validada, cabeceras de seguridad, guardia de
 * origen y errores uniformes. Las rutas se montan en `index.ts`.
 */
export function createApp() {
	const app = new Hono<AppEnv>().basePath("/api/v1");

	// Configuración de entornos: production + DEMO_MODE=true detiene toda la API (research R15).
	app.use(async (c, next) => {
		c.set("config", getConfig(c.env));
		await next();
	});

	app.use(
		secureHeaders({
			contentSecurityPolicy: {
				defaultSrc: ["'self'"],
				frameAncestors: ["'none'"],
				baseUri: ["'self'"],
				formAction: ["'self'"],
			},
			xFrameOptions: "DENY",
			referrerPolicy: "strict-origin-when-cross-origin",
			strictTransportSecurity: "max-age=31536000; includeSubDomains",
		}),
	);

	app.use(async (c, next) => {
		await next();
		c.header("Cache-Control", "no-store");
	});

	/**
	 * Protección CSRF (research R4): además de SameSite=Lax, toda petición que modifica datos debe
	 * traer un `Origin` igual al del sistema. Es más estricta que `csrf()` de Hono, que no revisa
	 * las peticiones JSON.
	 */
	app.use(async (c, next) => {
		if (UNSAFE_METHODS.has(c.req.method)) {
			const origin = c.req.header("Origin");
			if (!origin || origin !== new URL(c.req.url).origin) {
				throw new AppError("CSRF_REJECTED");
			}
		}
		await next();
	});

	app.route("/", healthRoutes);
	app.route("/", linkRoutes);
	app.route("/", authRoutes);
	app.route("/", demoRoutes);
	app.route("/", adminCatalogRoutes);
	app.route("/", adminOutboxRoutes);
	app.route("/", adminPenaltyRoutes);
	app.route("/", adminPharmacyRoutes);
	app.route("/", adminReportRoutes);
	app.route("/", adminUserRoutes);
	app.route("/", adminScheduleRoutes);
	app.route("/", availabilityRoutes);
	app.route("/", meAppointmentRoutes);
	app.route("/", meAssistantRoutes);
	app.route("/", meNotificationRoutes);
	app.route("/", meRoutes);
	app.route("/", doctorAgendaRoutes);
	app.route("/", doctorConsultationRoutes);
	app.route("/", doctorPrescriptionRoutes);
	app.route("/", meClinicalRoutes);
	app.route("/", doctorPatientRoutes);

	app.notFound((c) => errorResponse(c, new AppError("NOT_FOUND")));

	app.onError((error, c) => {
		if (error instanceof AppError) return errorResponse(c, error);
		if (error instanceof HTTPException && error.status === 400) {
			return errorResponse(c, new AppError("VALIDATION_ERROR"));
		}
		if (error instanceof ConfigError) {
			console.error("Configuración inválida:", error.message);
		} else {
			logError(error);
		}
		return errorResponse(c, new AppError("INTERNAL_ERROR"));
	});

	return app;
}
