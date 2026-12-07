/** "Mi Perfil" (CU-02 RF04; FR-016 a FR-019): datos, seguridad y notificaciones. */
import { formatDateTime } from "@shared/datetime";
import { initialsOf, ROLE_LABELS } from "@shared/roles";
import { fieldErrors, MESSAGES, phoneSchema } from "@shared/schemas/common";
import { changePasswordInput, NOTIFICATION_TYPE_LABELS, type NotificationType } from "@shared/schemas/profile";
import { KeyRound, RotateCw, Save } from "lucide-react";
import { useState, type FormEvent } from "react";
import {
	useChangePassword,
	usePreferences,
	useProfile,
	useSavePreferences,
	useUpdatePhone,
	type Preferences,
	type Profile,
} from "../api/profile";
import { isApiError } from "../api/client";
import { Button } from "../components/Button";
import { PasswordField } from "../components/PasswordField";
import { Tabs } from "../components/Tabs";
import { TextField } from "../components/TextField";
import { useToast } from "../components/Toast";
import { cn } from "../lib/cn";

type TabKey = "info" | "security" | "notifications";

const TABS: { key: TabKey; label: string }[] = [
	{ key: "info", label: "Información Personal" },
	{ key: "security", label: "Seguridad" },
	{ key: "notifications", label: "Notificaciones" },
];

function ErrorWithRetry({ message, onRetry, loading }: { message: string; onRetry: () => void; loading?: boolean }) {
	return (
		<div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-lg bg-chip-alerta px-4 py-3 text-sm text-guinda-800">
			<span className="font-medium">{message}</span>
			<Button variant="secondary" onClick={onRetry} loading={loading} icon={<RotateCw className="size-4" aria-hidden="true" />}>
				Reintentar
			</Button>
		</div>
	);
}

function PersonalInfo({ profile }: { profile: Profile }) {
	const update = useUpdatePhone();
	const toast = useToast();
	const [phone, setPhone] = useState(profile.phone ?? "");
	const [error, setError] = useState<string | null>(null);

	function check(value: string): string | null {
		if (value.trim() === "") return null;
		const parsed = phoneSchema.safeParse(value);
		return parsed.success ? null : MESSAGES.phone;
	}

	async function save() {
		const problem = check(phone);
		setError(problem);
		if (problem) return;
		try {
			await update.mutateAsync(phone.trim() === "" ? null : phone.trim());
			toast.show("Tus datos se guardaron.");
		} catch (err) {
			if (isApiError(err) && err.fields.phone) setError(err.fields.phone);
		}
	}

	const readOnly: [string, string | undefined][] = [
		["Nombres", profile.firstNames],
		["Apellidos", profile.lastNames],
		["DNI", profile.dni],
		["Correo institucional", profile.email],
		["Rol", ROLE_LABELS[profile.role]],
		...(profile.role === "student"
			? ([
					["Código de estudiante", profile.studentCode],
					["Escuela profesional", profile.school],
				] as [string, string | undefined][])
			: []),
		...(profile.role === "doctor"
			? ([
					["Número de colegiatura (CMP)", profile.cmp],
					["Especialidad", profile.specialty],
				] as [string, string | undefined][])
			: []),
		...(profile.role === "admin" ? ([["Cargo", profile.position]] as [string, string | undefined][]) : []),
	];

	return (
		<form
			noValidate
			onSubmit={(event: FormEvent<HTMLFormElement>) => {
				event.preventDefault();
				void save();
			}}
			className="space-y-5"
		>
			<p className="text-sm text-texto-secundario">
				Los datos institucionales los actualiza la Dirección de Bienestar Universitario. Puedes editar tu celular.
			</p>
			<div className="grid gap-4 sm:grid-cols-2">
				{readOnly.map(([label, value]) => (
					<TextField key={label} label={label} value={value ?? ""} readOnly />
				))}
				<TextField
					label="Celular"
					inputMode="numeric"
					maxLength={9}
					hint="9 dígitos, empieza por 9. Déjalo vacío si no deseas registrarlo."
					value={phone}
					onChange={(event) => {
						setPhone(event.target.value);
						if (error) setError(check(event.target.value));
					}}
					onBlur={() => setError(check(phone))}
					error={error}
				/>
			</div>
			{update.isError && !error && <ErrorWithRetry message={update.error.message} onRetry={() => void save()} loading={update.isPending} />}
			<Button type="submit" loading={update.isPending} icon={<Save className="size-4" aria-hidden="true" />}>
				Guardar cambios
			</Button>
		</form>
	);
}

function Security({ profile }: { profile: Profile }) {
	const change = useChangePassword();
	const toast = useToast();
	const [values, setValues] = useState({ currentPassword: "", newPassword: "", newPasswordConfirmation: "" });
	const [errors, setErrors] = useState<Record<string, string>>({});

	async function handleSubmit(event: FormEvent<HTMLFormElement>) {
		event.preventDefault();
		const parsed = changePasswordInput.safeParse(values);
		if (!parsed.success) {
			setErrors(fieldErrors(parsed.error));
			return;
		}
		setErrors({});
		try {
			await change.mutateAsync(parsed.data);
			setValues({ currentPassword: "", newPassword: "", newPasswordConfirmation: "" });
			toast.show("Tu contraseña se cambió. Se cerraron tus otras sesiones abiertas.");
		} catch (err) {
			if (isApiError(err)) setErrors(err.fields);
		}
	}

	const set = (key: keyof typeof values) => (event: { target: { value: string } }) =>
		setValues((current) => ({ ...current, [key]: event.target.value }));

	return (
		<div className="space-y-5">
			<p className="rounded-lg bg-superficie-sutil px-4 py-3 text-sm text-texto">
				Último cambio de contraseña:{" "}
				<strong>{profile.passwordChangedAt ? `${formatDateTime(profile.passwordChangedAt)} (hora de Lima)` : "sin registro"}</strong>
			</p>
			<form noValidate onSubmit={handleSubmit} className="max-w-xl space-y-4">
				<PasswordField
					label="Contraseña actual"
					autoComplete="current-password"
					value={values.currentPassword}
					onChange={set("currentPassword")}
					error={errors.currentPassword}
				/>
				<PasswordField
					label="Nueva contraseña"
					autoComplete="new-password"
					hint={MESSAGES.password}
					value={values.newPassword}
					onChange={set("newPassword")}
					error={errors.newPassword}
				/>
				<PasswordField
					label="Confirmar nueva contraseña"
					autoComplete="new-password"
					value={values.newPasswordConfirmation}
					onChange={set("newPasswordConfirmation")}
					error={errors.newPasswordConfirmation}
				/>
				{change.isError && Object.keys(change.error.fields).length === 0 && (
					<p role="alert" className="rounded-lg bg-chip-alerta px-4 py-3 text-sm font-medium text-guinda-800">
						{change.error.message}
					</p>
				)}
				<Button type="submit" loading={change.isPending} icon={<KeyRound className="size-4" aria-hidden="true" />}>
					Cambiar contraseña
				</Button>
			</form>
		</div>
	);
}

function Notifications({ initial }: { initial: Preferences }) {
	const save = useSavePreferences();
	const toast = useToast();
	const [preferences, setPreferences] = useState(initial.preferences);

	function toggle(type: NotificationType) {
		setPreferences((current) => current.map((item) => (item.type === type ? { ...item, emailEnabled: !item.emailEnabled } : item)));
	}

	async function submit() {
		try {
			await save.mutateAsync({ preferences });
			toast.show("Tus preferencias se guardaron.");
		} catch {
			// Se muestra el error con "Reintentar".
		}
	}

	return (
		<div className="space-y-5">
			<p className="text-sm text-texto-secundario">
				Elige qué avisos quieres recibir también por correo. Los avisos dentro de la aplicación no se pueden desactivar.
			</p>
			<ul className="divide-y divide-texto/10 rounded-lg ring-1 ring-texto/10">
				{preferences.map((item) => (
					<li key={item.type} className="flex items-center justify-between gap-4 px-4 py-3">
						<span id={`pref-${item.type}`} className="text-texto">
							{NOTIFICATION_TYPE_LABELS[item.type]}
						</span>
						<button
							type="button"
							role="switch"
							aria-checked={item.emailEnabled}
							aria-labelledby={`pref-${item.type}`}
							onClick={() => toggle(item.type)}
							className={cn(
								"relative h-6 w-11 shrink-0 rounded-full transition-colors",
								item.emailEnabled ? "bg-guinda-700" : "bg-texto/30",
							)}
						>
							<span
								aria-hidden="true"
								className={cn(
									"absolute top-0.5 left-0.5 size-5 rounded-full bg-blanco transition-transform",
									item.emailEnabled && "translate-x-5",
								)}
							/>
							<span className="sr-only">Correo</span>
						</button>
					</li>
				))}
			</ul>
			{save.isError && <ErrorWithRetry message={save.error.message} onRetry={() => void submit()} loading={save.isPending} />}
			<Button loading={save.isPending} onClick={() => void submit()} icon={<Save className="size-4" aria-hidden="true" />}>
				Guardar preferencias
			</Button>
		</div>
	);
}

export function ProfilePage() {
	const [tab, setTab] = useState<TabKey>("info");
	const profile = useProfile();
	const preferences = usePreferences();

	return (
		<div className="mx-auto max-w-4xl space-y-6">
			<header className="flex items-center gap-4">
				{profile.data && (
					<span aria-hidden="true" className="grid size-14 place-items-center rounded-full bg-chip-rosa text-lg font-semibold text-guinda-700">
						{initialsOf(profile.data.firstNames, profile.data.lastNames)}
					</span>
				)}
				<div>
					<h1 className="font-serif text-3xl font-bold text-texto">Mi Perfil</h1>
					{profile.data && (
						<p className="text-texto-secundario">
							{profile.data.firstNames} {profile.data.lastNames} · {ROLE_LABELS[profile.data.role]}
						</p>
					)}
				</div>
			</header>
			<section className="rounded-card bg-superficie p-5 shadow-card sm:p-6">
				{profile.isPending ? (
					<p role="status" className="text-texto-secundario">
						Cargando tu perfil…
					</p>
				) : profile.isError ? (
					<ErrorWithRetry message={profile.error.message} onRetry={() => void profile.refetch()} />
				) : (
					<Tabs label="Secciones del perfil" items={TABS} value={tab} onChange={setTab}>
						{tab === "info" && <PersonalInfo profile={profile.data} />}
						{tab === "security" && <Security profile={profile.data} />}
						{tab === "notifications" &&
							(preferences.data ? (
								<Notifications initial={preferences.data} />
							) : preferences.isError ? (
								<ErrorWithRetry message={preferences.error.message} onRetry={() => void preferences.refetch()} />
							) : (
								<p role="status" className="text-texto-secundario">
									Cargando preferencias…
								</p>
							))}
					</Tabs>
				)}
			</section>
		</div>
	);
}
