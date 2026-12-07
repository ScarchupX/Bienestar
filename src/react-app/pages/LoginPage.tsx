/** Inicio de sesión (CU-01; FR-001 a FR-005, FR-008), según docs/contexto/ui/07-login.png. */
import { ERRORS, lockedMessage, type ErrorCode } from "@shared/errors";
import { MESA_DE_PARTES_URL } from "../layout/Topbar";
import type { Role } from "@shared/roles";
import { loginInput } from "@shared/schemas/auth";
import { fieldErrors } from "@shared/schemas/common";
import {
	ArrowRight,
	AtSign,
	CircleCheck,
	FileSearch,
	GraduationCap,
	Info,
	LogIn,
	MessageSquareText,
	ShieldCheck,
	ShieldPlus,
	Stethoscope,
} from "lucide-react";
import { useRef, useState, type FormEvent } from "react";
import { Link, useLocation, useNavigate, useSearchParams } from "react-router";
import type { ApiError } from "../api/client";
import { useDemoAccounts, useLogin, type DemoAccount } from "../api/session";
import { Button } from "../components/Button";
import { PasswordField } from "../components/PasswordField";
import { TextField } from "../components/TextField";
import { InstitutionalCard, PublicLayout } from "../layout/PublicLayout";
import { cn } from "../lib/cn";
import { nextPathFor } from "../lib/next";

const ROLE_ICON: Record<Role, typeof GraduationCap> = {
	student: GraduationCap,
	doctor: Stethoscope,
	admin: ShieldCheck,
};

const ROLE_CHIP: Record<Role, { label: string; className: string }> = {
	student: { label: "Estudiante", className: "bg-superficie-sutil text-texto" },
	doctor: { label: "Médico", className: "bg-chip-rosa text-guinda-800" },
	admin: { label: "Administrador", className: "bg-chip-rosa text-guinda-800" },
};

/** Avisos que llegan por `?aviso=` cuando la sesión terminó en otra pantalla. */
const NOTICE_CODES: readonly ErrorCode[] = ["UNAUTHENTICATED", "ACCOUNT_SUSPENDED", "ACCOUNT_INACTIVE"];

function errorText(error: ApiError): string {
	if (error.code === "ACCOUNT_LOCKED" && error.retryAfterSeconds) return lockedMessage(error.retryAfterSeconds);
	return error.message;
}

export function LoginPage() {
	const navigate = useNavigate();
	const location = useLocation();
	const [params] = useSearchParams();
	const login = useLogin();
	const demo = useDemoAccounts();
	const [email, setEmail] = useState("");
	const [password, setPassword] = useState("");
	const [errors, setErrors] = useState<Record<string, string>>({});
	const passwordRef = useRef<HTMLInputElement>(null);

	const success = (location.state as { notice?: string } | null)?.notice;
	const aviso = params.get("aviso") as ErrorCode | null;
	const notice = aviso && NOTICE_CODES.includes(aviso) ? ERRORS[aviso].message : null;

	async function handleSubmit(event: FormEvent<HTMLFormElement>) {
		event.preventDefault();
		const parsed = loginInput.safeParse({ email, password });
		if (!parsed.success) {
			setErrors(fieldErrors(parsed.error));
			return;
		}
		setErrors({});
		try {
			const session = await login.mutateAsync(parsed.data);
			navigate(nextPathFor(params.get("next"), session.user.role, session.homePath), { replace: true });
		} catch (error) {
			// FR-002: la contraseña se borra y el correo se conserva.
			setPassword("");
			const apiError = error as ApiError;
			if (apiError.code === "VALIDATION_ERROR") setErrors(apiError.fields);
			passwordRef.current?.focus();
		}
	}

	function fill(account: DemoAccount) {
		setEmail(account.email);
		setPassword(account.password);
		setErrors({});
		login.reset();
	}

	const failure = login.error && login.error.code !== "VALIDATION_ERROR" ? errorText(login.error) : null;

	return (
		<PublicLayout wide>
			<InstitutionalCard className="lg:flex-[1.45]">
				{success && (
					<p role="status" className="mb-5 flex items-start gap-2 rounded-lg bg-exito-fondo px-4 py-3 text-sm font-medium text-exito-texto">
						<CircleCheck className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
						{success}
					</p>
				)}
				{notice && !failure && (
					<p role="status" className="mb-5 rounded-lg bg-advertencia-fondo px-4 py-3 text-sm font-medium text-advertencia-texto">
						{notice}
					</p>
				)}
				<form noValidate onSubmit={handleSubmit} className="space-y-5">
					<TextField
						label="Correo Institucional UNSCH"
						type="email"
						autoComplete="username"
						inputMode="email"
						placeholder="usuario@unsch.edu.pe"
						leadingIcon={<AtSign className="size-5" />}
						hint="Ingrese su cuenta @unsch.edu.pe provista por la universidad."
						value={email}
						onChange={(event) => setEmail(event.target.value)}
						error={errors.email}
					/>
					<PasswordField
						ref={passwordRef}
						label="Contraseña"
						autoComplete="current-password"
						value={password}
						onChange={(event) => setPassword(event.target.value)}
						error={errors.password}
						labelAside={
							<Link to="/recuperar" className="text-sm font-medium text-rojo-600 hover:underline">
								¿Olvidó su contraseña institucional?
							</Link>
						}
					/>
					{failure && (
						<p role="alert" className="rounded-lg bg-chip-alerta px-4 py-3 text-sm font-medium text-guinda-800">
							{failure}
						</p>
					)}
					<Button
						type="submit"
						className="w-full py-4 text-lg shadow-card"
						loading={login.isPending}
						icon={<LogIn className="size-5" aria-hidden="true" />}
					>
						Iniciar Sesión
					</Button>
				</form>
				<div className="mt-8 flex flex-col gap-3 rounded-lg bg-superficie-sutil px-4 py-3 text-sm text-texto-secundario sm:flex-row sm:items-center sm:justify-between">
					<p className="flex items-center gap-2">
						<ShieldCheck className="size-4 text-rojo-600" aria-hidden="true" />
						Conexión segura HTTPS • Dirección de Bienestar Universitario
					</p>
					<a
						href={MESA_DE_PARTES_URL}
						target="_blank"
						rel="noreferrer"
						className="flex items-center gap-2 font-medium text-texto hover:underline"
					>
						<MessageSquareText className="size-4" aria-hidden="true" />
						Mesa de Partes Virtual
						<span className="sr-only">(se abre en una pestaña nueva)</span>
					</a>
				</div>
			</InstitutionalCard>

			<aside className="flex w-full flex-col gap-6 lg:flex-1">
				<section className="relative overflow-hidden rounded-card bg-guinda-800 p-7 text-blanco shadow-card sobre-guinda">
					<p className="flex items-center gap-2 text-sm font-semibold tracking-wider uppercase">
						<ShieldPlus className="size-5" aria-hidden="true" />
						Atención sanitaria integral
					</p>
					<h2 className="mt-4 font-serif text-2xl leading-snug font-bold sm:text-3xl">
						Portal Institucional de Salud Estudiantil y Docente
					</h2>
					<p className="mt-4 leading-relaxed text-blanco/90">
						Acceso centralizado para reservaciones médicas en Medicina General, Odontología, Psicopedagogía,
						Nutrición y Asistencia Social Universitaria.
					</p>
				</section>

				{demo.data && demo.data.length > 0 && (
					<section aria-labelledby="accesos-prueba" className="rounded-card bg-superficie p-6 shadow-card">
						<div className="flex items-center justify-between gap-3">
							<h2 id="accesos-prueba" className="flex items-center gap-2 text-xl font-semibold text-texto">
								<FileSearch className="size-5 text-rojo-600" aria-hidden="true" />
								Accesos de Prueba
							</h2>
							<span className="rounded bg-superficie-sutil px-2 py-1 text-xs font-bold text-texto">
								DEMO v{__APP_VERSION__}
							</span>
						</div>
						<p className="mt-3 text-sm text-texto-secundario">
							Haga clic en un perfil para autocompletar el formulario e ingresar según el rol institucional:
						</p>
						<ul className="mt-4 space-y-3">
							{demo.data.map((account) => {
								const Icon = ROLE_ICON[account.role];
								const chip = ROLE_CHIP[account.role];
								return (
									<li key={account.email}>
										<button
											type="button"
											onClick={() => fill(account)}
											className="flex w-full items-center gap-3 rounded-lg bg-superficie-sutil p-3 text-left hover:bg-fondo"
										>
											<span className="grid size-10 shrink-0 place-items-center rounded-full bg-chip-rosa text-guinda-700">
												<Icon className="size-5" aria-hidden="true" />
											</span>
											<span className="min-w-0 flex-1">
												<span className="flex flex-wrap items-center gap-2">
													<span className="font-semibold text-texto">{account.displayName}</span>
													<span className={cn("rounded px-2 py-0.5 text-xs font-semibold", chip.className)}>
														{chip.label}
													</span>
												</span>
												<span className="block truncate text-sm text-texto-secundario">
													{account.email} • {account.detail}
												</span>
											</span>
											<ArrowRight className="size-5 shrink-0 text-texto-secundario" aria-hidden="true" />
										</button>
									</li>
								);
							})}
						</ul>
					</section>
				)}

				<section className="flex gap-3 px-2 text-sm text-texto-secundario">
					<Info className="mt-0.5 size-5 shrink-0 text-texto" aria-hidden="true" />
					<div>
						<h2 className="font-semibold text-texto">Horario de Atención Presencial</h2>
						<p>
							Pabellón de Bienestar Universitario, Ciudad Universitaria: Lunes a Viernes de 07:30 a 16:30 hrs.
						</p>
					</div>
				</section>
			</aside>
		</PublicLayout>
	);
}
