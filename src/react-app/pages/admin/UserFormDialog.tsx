/**
 * Alta y edición de usuarios (FR-025, FR-026, FR-029): el rol solo se elige al crear; validación al
 * salir de cada campo con los esquemas compartidos; errores del servidor en cada campo.
 */
import type { AffectedAppointment } from "@shared/appointments";
import { ROLE_LABELS, ROLES, type Role } from "@shared/roles";
import { fieldErrors } from "@shared/schemas/common";
import { createUserInput, type CreateUserInput, type UpdateUserInput } from "@shared/schemas/users";
import { RefreshCw } from "lucide-react";
import { useState, type FormEvent } from "react";
import {
	useCatalogs,
	useCreateUser,
	useUpdateUser,
	useUserDetail,
	type UserDetail,
} from "../../api/admin";
import { isApiError } from "../../api/client";
import { AffectedAppointmentsDialog } from "./AffectedAppointmentsDialog";
import { Button } from "../../components/Button";
import { Dialog } from "../../components/Dialog";
import { SelectField } from "../../components/SelectField";
import { TextField } from "../../components/TextField";
import { useToast } from "../../components/Toast";

type FieldName =
	| "role"
	| "firstNames"
	| "lastNames"
	| "dni"
	| "email"
	| "phone"
	| "studentCode"
	| "schoolId"
	| "cmp"
	| "specialtyId"
	| "position";

type Values = Record<FieldName, string>;

const EMPTY: Values = {
	role: "student",
	firstNames: "",
	lastNames: "",
	dni: "",
	email: "",
	phone: "",
	studentCode: "",
	schoolId: "",
	cmp: "",
	specialtyId: "",
	position: "",
};

function valuesFrom(detail: UserDetail): Values {
	return {
		role: detail.role,
		firstNames: detail.firstNames,
		lastNames: detail.lastNames,
		dni: detail.dni,
		email: detail.email,
		phone: detail.phone ?? "",
		studentCode: detail.studentCode ?? "",
		schoolId: detail.schoolId ?? "",
		cmp: detail.cmp ?? "",
		specialtyId: detail.specialtyId ?? "",
		position: detail.position ?? "",
	};
}

/** Objeto para el esquema de alta (también valida la edición: los campos son los mismos). */
function toInput(values: Values): Record<string, unknown> {
	const base = {
		role: values.role,
		firstNames: values.firstNames,
		lastNames: values.lastNames,
		dni: values.dni,
		email: values.email,
		phone: values.phone.trim() === "" ? null : values.phone,
	};
	if (values.role === "student")
		return { ...base, studentCode: values.studentCode, schoolId: values.schoolId };
	if (values.role === "doctor")
		return { ...base, cmp: values.cmp, specialtyId: values.specialtyId };
	return { ...base, position: values.position };
}

/** Solo los campos que cambiaron respecto del detalle, más la versión leída (R13). */
function changes(parsed: CreateUserInput, detail: UserDetail): UpdateUserInput {
	const update: UpdateUserInput = { version: detail.version };
	const current = valuesFrom(detail);
	for (const [key, value] of Object.entries(parsed) as [
		keyof CreateUserInput & string,
		unknown,
	][]) {
		if (key === "role") continue;
		const before = key === "phone" ? (detail.phone ?? null) : current[key as FieldName];
		if (value !== before) (update as Record<string, unknown>)[key] = value;
	}
	return update;
}

export interface UserFormDialogProps {
	open: boolean;
	/** `null` = alta de un usuario nuevo. */
	userId: string | null;
	onClose: () => void;
}

export function UserFormDialog({ open, userId, onClose }: UserFormDialogProps) {
	if (!open) return null;
	return userId === null ? (
		<UserForm detail={null} onClose={onClose} />
	) : (
		<EditUserForm userId={userId} onClose={onClose} />
	);
}

/** Carga el detalle; "Recargar datos" vuelve a montar el formulario con la versión nueva (R13). */
function EditUserForm({ userId, onClose }: { userId: string; onClose: () => void }) {
	const detail = useUserDetail(userId);
	if (!detail.data) {
		return (
			<Dialog open title="Editar usuario" onClose={onClose}>
				<p role={detail.isError ? "alert" : "status"} className="text-texto-secundario">
					{detail.isError ? detail.error.message : "Cargando datos del usuario…"}
				</p>
			</Dialog>
		);
	}
	return (
		<UserForm
			key={detail.data.version}
			detail={detail.data}
			onClose={onClose}
			onReload={() => void detail.refetch()}
		/>
	);
}

function UserForm({
	detail,
	onClose,
	onReload,
}: {
	detail: UserDetail | null;
	onClose: () => void;
	onReload?: () => void;
}) {
	const editing = detail !== null;
	const catalogs = useCatalogs();
	const create = useCreateUser();
	const update = useUpdateUser();
	const toast = useToast();
	const [values, setValues] = useState<Values>(detail ? valuesFrom(detail) : EMPTY);
	const [errors, setErrors] = useState<Partial<Record<FieldName, string>>>({});
	const [formError, setFormError] = useState<string | null>(null);
	const [conflict, setConflict] = useState(false);
	const [affected, setAffected] = useState<AffectedAppointment[]>();

	const role = values.role as Role;
	const formId = "formulario-usuario";

	function validate(next: Values, only?: Partial<Record<FieldName, boolean>>) {
		const parsed = createUserInput.safeParse(toInput(next));
		const all = parsed.success
			? {}
			: (fieldErrors(parsed.error) as Partial<Record<FieldName, string>>);
		if (!only) return all;
		return Object.fromEntries(
			Object.entries(all).filter(([key]) => only[key as FieldName]),
		) as Partial<Record<FieldName, string>>;
	}

	function set(field: FieldName, value: string) {
		const next = { ...values, [field]: value };
		setValues(next);
		// El error de un campo desaparece en cuanto se corrige.
		if (errors[field])
			setErrors((current) => ({ ...current, [field]: validate(next, { [field]: true })[field] }));
	}

	function blur(field: FieldName) {
		setErrors((current) => ({ ...current, [field]: validate(values, { [field]: true })[field] }));
	}

	function handleSubmit(event: FormEvent<HTMLFormElement>) {
		event.preventDefault();
		void save();
	}

	async function save(confirmedAppointmentIds?: string[]) {
		const parsed = createUserInput.safeParse(toInput(values));
		if (!parsed.success) {
			setErrors(fieldErrors(parsed.error) as Partial<Record<FieldName, string>>);
			return;
		}
		setErrors({});
		setFormError(null);
		try {
			if (detail) {
				await update.mutateAsync({ id: detail.id, input: { ...changes(parsed.data, detail), confirmedAppointmentIds } });
				toast.show("Los datos del usuario se guardaron.");
			} else {
				await create.mutateAsync(parsed.data);
				toast.show("Usuario creado. Se envió el enlace de activación a la bandeja simulada.");
			}
			onClose();
		} catch (error) {
			if (isApiError(error, "APPOINTMENTS_AFFECTED")) {
				setAffected(error.affected);
				return;
			}
			setAffected(undefined);
			if (isApiError(error, "VERSION_CONFLICT")) {
				setConflict(true);
				setFormError(error.message);
			} else if (isApiError(error) && Object.keys(error.fields).length > 0) {
				setErrors(error.fields as Partial<Record<FieldName, string>>);
				setFormError(error.message);
			} else {
				setFormError((error as Error).message);
			}
		}
	}

	const pending = create.isPending || update.isPending;
	const field = (name: FieldName) => ({
		value: values[name],
		onChange: (event: { target: { value: string } }) => set(name, event.target.value),
		onBlur: () => blur(name),
		error: errors[name],
	});

	if (affected) {
		return (
			<AffectedAppointmentsDialog
				affected={affected}
				fixedReason="El médico cambió de especialidad."
				loading={pending}
				onClose={() => setAffected(undefined)}
				onConfirm={(ids) => void save(ids)}
			/>
		);
	}

	return (
		<Dialog
			open
			size="lg"
			title={editing ? "Editar usuario" : "Nuevo usuario"}
			description={
				editing
					? "El rol no se puede cambiar una vez creado el usuario."
					: "El usuario recibirá un enlace de activación de 72 horas para fijar su contraseña."
			}
			onClose={onClose}
			footer={
				<>
					<Button variant="secondary" onClick={onClose}>
						Cancelar
					</Button>
					<Button type="submit" form={formId} loading={pending} disabled={conflict}>
						{editing ? "Guardar cambios" : "Crear usuario"}
					</Button>
				</>
			}
		>
			<form id={formId} noValidate onSubmit={handleSubmit} className="grid gap-4 sm:grid-cols-2">
				{editing ? (
					<TextField label="Rol" value={ROLE_LABELS[role]} readOnly className="sm:col-span-2" />
				) : (
					<SelectField
						label="Rol"
						required
						{...field("role")}
						className="sm:col-span-2"
						data-autofocus
					>
						{ROLES.map((option) => (
							<option key={option} value={option}>
								{ROLE_LABELS[option]}
							</option>
						))}
					</SelectField>
				)}
				<TextField
					label="Nombres"
					required
					autoComplete="off"
					maxLength={80}
					{...field("firstNames")}
				/>
				<TextField
					label="Apellidos"
					required
					autoComplete="off"
					maxLength={80}
					{...field("lastNames")}
				/>
				<TextField
					label="DNI"
					required
					inputMode="numeric"
					maxLength={8}
					hint="8 dígitos."
					{...field("dni")}
				/>
				<TextField
					label="Correo institucional"
					required
					type="email"
					autoComplete="off"
					hint="Debe terminar en @unsch.edu.pe."
					{...field("email")}
				/>
				<TextField
					label="Celular (opcional)"
					inputMode="numeric"
					maxLength={9}
					hint="9 dígitos, empieza por 9."
					{...field("phone")}
				/>
				{role === "student" && (
					<>
						<TextField
							label="Código de estudiante"
							required
							inputMode="numeric"
							maxLength={8}
							{...field("studentCode")}
						/>
						<SelectField
							label="Escuela profesional"
							required
							{...field("schoolId")}
							className="sm:col-span-2"
						>
							<option value="">Selecciona una escuela</option>
							{catalogs.data?.schools.map((school) => (
								<option key={school.id} value={school.id}>
									{school.name} — {school.faculty}
								</option>
							))}
						</SelectField>
					</>
				)}
				{role === "doctor" && (
					<>
						<TextField
							label="Número de colegiatura (CMP)"
							required
							inputMode="numeric"
							maxLength={6}
							{...field("cmp")}
						/>
						<SelectField label="Especialidad" required {...field("specialtyId")}>
							<option value="">Selecciona una especialidad</option>
							{catalogs.data?.specialties
								.filter((specialty) => specialty.bookable)
								.map((specialty) => (
									<option key={specialty.id} value={specialty.id}>
										{specialty.name}
									</option>
								))}
						</SelectField>
					</>
				)}
				{role === "admin" && (
					<TextField label="Cargo" required maxLength={80} {...field("position")} />
				)}
				{formError && (
					<div
						role="alert"
						className="rounded-lg bg-chip-alerta px-4 py-3 text-sm font-medium text-guinda-800 sm:col-span-2"
					>
						<p>{formError}</p>
						{conflict && (
							<Button
								variant="secondary"
								className="mt-2"
								icon={<RefreshCw className="size-4" aria-hidden="true" />}
								onClick={onReload}
							>
								Recargar datos
							</Button>
						)}
					</div>
				)}
			</form>
		</Dialog>
	);
}
