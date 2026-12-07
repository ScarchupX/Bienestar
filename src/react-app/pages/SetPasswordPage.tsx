/**
 * Fijar contraseña con un enlace: `/activar` (activación, FR-022) y `/restablecer` (FR-024).
 * El token solo viaja en la URL; nunca se guarda en el navegador.
 */
import { setPasswordInput } from "@shared/schemas/auth";
import { MESSAGES, fieldErrors } from "@shared/schemas/common";
import { formatDateTime } from "@shared/datetime";
import { CircleAlert, KeyRound } from "lucide-react";
import { useState, type FormEvent } from "react";
import { Link, useNavigate, useSearchParams } from "react-router";
import { isApiError } from "../api/client";
import { useSetPassword, useVerifyLink } from "../api/links";
import { Button } from "../components/Button";
import { PasswordField } from "../components/PasswordField";
import { TextField } from "../components/TextField";
import { InstitutionalCard, PublicLayout } from "../layout/PublicLayout";

export interface SetPasswordPageProps {
	mode: "activation" | "reset";
}

const COPY = {
	activation: {
		title: "Activa tu cuenta",
		intro: "Crea la contraseña con la que ingresarás al sistema.",
		submit: "Activar cuenta",
		done: "Tu cuenta está activa. Ya puedes iniciar sesión.",
	},
	reset: {
		title: "Restablece tu contraseña",
		intro: "Crea una contraseña nueva. Se cerrarán las sesiones abiertas de tu cuenta.",
		submit: "Guardar contraseña",
		done: "Tu contraseña se cambió. Ya puedes iniciar sesión.",
	},
} as const;

export function SetPasswordPage({ mode }: SetPasswordPageProps) {
	const [params] = useSearchParams();
	const token = params.get("token");
	const navigate = useNavigate();
	const link = useVerifyLink(token);
	const setPassword = useSetPassword();
	const [password, setPasswordValue] = useState("");
	const [confirmation, setConfirmation] = useState("");
	const [errors, setErrors] = useState<Record<string, string>>({});
	const copy = COPY[mode];

	const invalid = !token || link.isError || setPassword.error?.status === 410;

	async function handleSubmit(event: FormEvent<HTMLFormElement>) {
		event.preventDefault();
		const parsed = setPasswordInput.safeParse({ token, password, passwordConfirmation: confirmation });
		if (!parsed.success) {
			setErrors(fieldErrors(parsed.error));
			return;
		}
		setErrors({});
		try {
			await setPassword.mutateAsync(parsed.data);
			navigate("/login", { replace: true, state: { notice: copy.done } });
		} catch (error) {
			if (isApiError(error, "VALIDATION_ERROR")) setErrors(error.fields);
		}
	}

	return (
		<PublicLayout>
			<InstitutionalCard>
				{link.isPending && token ? (
					<p role="status" className="text-center text-texto-secundario">
						Verificando el enlace…
					</p>
				) : invalid ? (
					<div role="alert" className="text-center">
						<CircleAlert className="mx-auto size-10 text-rojo-600" aria-hidden="true" />
						<h2 className="mt-3 font-serif text-2xl font-bold text-texto">El enlace no es válido o ya caducó</h2>
						<p className="mt-2 text-texto-secundario">
							Los enlaces se pueden usar una sola vez. Pide uno nuevo para continuar.
						</p>
						<Link
							to="/recuperar"
							className="mt-6 inline-flex items-center justify-center rounded-lg bg-guinda-700 px-4 py-2.5 font-semibold text-blanco hover:bg-guinda-900"
						>
							Solicitar uno nuevo
						</Link>
					</div>
				) : (
					<form noValidate onSubmit={handleSubmit} className="space-y-5">
						<div>
							<h2 className="font-serif text-2xl font-bold text-texto">{copy.title}</h2>
							<p className="mt-1 text-texto-secundario">{copy.intro}</p>
						</div>
						<TextField label="Correo Institucional UNSCH" value={link.data?.email ?? ""} readOnly />
						<PasswordField
							label="Nueva contraseña"
							autoComplete="new-password"
							value={password}
							onChange={(event) => setPasswordValue(event.target.value)}
							hint={MESSAGES.password}
							error={errors.password}
							required
						/>
						<PasswordField
							label="Confirmar contraseña"
							autoComplete="new-password"
							value={confirmation}
							onChange={(event) => setConfirmation(event.target.value)}
							error={errors.passwordConfirmation}
							required
						/>
						{setPassword.error && setPassword.error.code !== "VALIDATION_ERROR" && (
							<p role="alert" className="text-sm font-medium text-rojo-600">
								{setPassword.error.message}
							</p>
						)}
						{link.data && (
							<p className="text-xs text-texto-secundario">Este enlace vence el {formatDateTime(link.data.expiresAt)}.</p>
						)}
						<Button
							type="submit"
							className="w-full py-3"
							loading={setPassword.isPending}
							icon={<KeyRound className="size-5" aria-hidden="true" />}
						>
							{copy.submit}
						</Button>
					</form>
				)}
			</InstitutionalCard>
		</PublicLayout>
	);
}
