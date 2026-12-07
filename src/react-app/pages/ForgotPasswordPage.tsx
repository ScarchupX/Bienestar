/** Recuperación de contraseña en `/recuperar` (CU-02, FR-021), con la tarjeta del login. */
import { passwordResetRequestInput } from "@shared/schemas/auth";
import { fieldErrors } from "@shared/schemas/common";
import { ArrowLeft, AtSign, CircleCheck, Send } from "lucide-react";
import { useState, type FormEvent } from "react";
import { Link } from "react-router";
import { useRequestPasswordReset } from "../api/session";
import { Button } from "../components/Button";
import { TextField } from "../components/TextField";
import { InstitutionalCard, PublicLayout } from "../layout/PublicLayout";

export function ForgotPasswordPage() {
	const request = useRequestPasswordReset();
	const [email, setEmail] = useState("");
	const [error, setError] = useState<string | null>(null);

	function check(value: string): string | null {
		const parsed = passwordResetRequestInput.safeParse({ email: value });
		return parsed.success ? null : (fieldErrors(parsed.error).email ?? null);
	}

	async function handleSubmit(event: FormEvent<HTMLFormElement>) {
		event.preventDefault();
		const problem = check(email);
		setError(problem);
		if (problem) return;
		try {
			await request.mutateAsync(email);
		} catch {
			// El mensaje del error se muestra abajo.
		}
	}

	return (
		<PublicLayout>
			<InstitutionalCard>
				<h2 className="font-serif text-2xl font-bold text-texto">Recuperar contraseña</h2>
				<p className="mt-1 text-texto-secundario">
					Ingresa tu correo institucional y te enviaremos un enlace para crear una contraseña nueva. El enlace vence en 30
					minutos.
				</p>
				{request.isSuccess ? (
					<p role="status" className="mt-6 flex items-start gap-2 rounded-lg bg-exito-fondo px-4 py-3 text-sm font-medium text-exito-texto">
						<CircleCheck className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
						{request.data.message}
					</p>
				) : (
					<form noValidate onSubmit={handleSubmit} className="mt-6 space-y-5">
						<TextField
							label="Correo Institucional UNSCH"
							type="email"
							autoComplete="username"
							inputMode="email"
							placeholder="usuario@unsch.edu.pe"
							leadingIcon={<AtSign className="size-5" />}
							value={email}
							onChange={(event) => {
								setEmail(event.target.value);
								if (error) setError(check(event.target.value));
							}}
							onBlur={() => email && setError(check(email))}
							error={error}
						/>
						{request.isError && (
							<p role="alert" className="rounded-lg bg-chip-alerta px-4 py-3 text-sm font-medium text-guinda-800">
								{request.error.message}
							</p>
						)}
						<Button type="submit" className="w-full py-3" loading={request.isPending} icon={<Send className="size-5" aria-hidden="true" />}>
							Enviar enlace
						</Button>
					</form>
				)}
				<Link to="/login" className="mt-6 inline-flex items-center gap-2 font-semibold text-guinda-700 hover:underline">
					<ArrowLeft className="size-4" aria-hidden="true" />
					Volver a iniciar sesión
				</Link>
			</InstitutionalCard>
		</PublicLayout>
	);
}
