/**
 * Administración de usuarios (CU-03; FR-025 a FR-034a; research R12, R13). Cada operación de
 * varias tablas se aplica en un único `batch` (constitución V). Nunca se borra un usuario (FR-033).
 */
import { initialsOf, ROLE_LABELS, type Role } from "@shared/roles";
import { normalizeSearchTerm, searchTextOf } from "@shared/search";
import type { ChangeStatusInput, CreateUserInput, ListUsersQuery, UpdateUserInput, UserStatus } from "@shared/schemas/users";
import { and, asc, count, desc, eq, ne, sql, type SQL } from "drizzle-orm";
import { alias } from "drizzle-orm/sqlite-core";
import type { BatchItem } from "drizzle-orm/batch";
import type { Db } from "../db/client";
import {
	administrador,
	escuelaProfesional,
	especialidad,
	estudiante,
	eventoSeguridad,
	medico,
	usuario,
} from "../db/schema";
import { OutboxEmailSender } from "../email/outbox-email-sender";
import { activationEmail, resetEmail } from "../email/templates";
import { AppError } from "../errors";
import { buildEventStatement, describeEvent, eventLabel, parseDetail, type EventType } from "./audit";
import { runWithAffected } from "./affected";
import type { Statement as SqlStatement } from "./db-utils";
import { buildLink } from "./links";
import { revokeAllStatement } from "./sessions";

export const PAGE_SIZE = 10;

export interface PageMeta {
	page: number;
	pageSize: number;
	total: number;
	totalPages: number;
}

export function pageMeta(page: number, total: number): PageMeta {
	return { page, pageSize: PAGE_SIZE, total, totalPages: Math.max(1, Math.ceil(total / PAGE_SIZE)) };
}

export interface UserRow {
	id: string;
	fullName: string;
	initials: string;
	email: string;
	dni: string;
	code: string | null;
	role: Role;
	roleLabel: string;
	affiliation: { title: string; subtitle: string | null };
	status: UserStatus;
	activationPending: boolean;
	version: number;
}

export interface UserDetail extends UserRow {
	firstNames: string;
	lastNames: string;
	phone: string | null;
	statusReason: string | null;
	statusChangedAt: number | null;
	createdAt: number;
	studentCode?: string;
	schoolId?: string;
	cmp?: string;
	specialtyId?: string;
	position?: string;
}

/** "Quispe Huamán", "Juan Carlos" → "QUISPE HUAMÁN, JUAN CARLOS" (como el prototipo). */
export function fullNameOf(firstNames: string, lastNames: string): string {
	return `${lastNames}, ${firstNames}`.toLocaleUpperCase("es-PE");
}

// ---------------------------------------------------------------------------------------------
// Consultas
// ---------------------------------------------------------------------------------------------

const rowColumns = {
	id: usuario.id,
	email: usuario.email,
	role: usuario.role,
	status: usuario.status,
	statusReason: usuario.statusReason,
	statusChangedAt: usuario.statusChangedAt,
	firstNames: usuario.firstNames,
	lastNames: usuario.lastNames,
	dni: usuario.dni,
	phone: usuario.phone,
	activatedAt: usuario.activatedAt,
	version: usuario.version,
	createdAt: usuario.createdAt,
	studentCode: estudiante.studentCode,
	schoolId: estudiante.escuelaProfesionalId,
	schoolName: escuelaProfesional.name,
	faculty: escuelaProfesional.faculty,
	cmp: medico.cmp,
	specialtyId: medico.especialidadId,
	specialtyName: especialidad.name,
	position: administrador.position,
};

/** Usuario con su perfil de rol (uniones externas: un perfil ausente deja columnas nulas). */
function selectUsers(db: Db) {
	return db
		.select(rowColumns)
		.from(usuario)
		.leftJoin(estudiante, eq(estudiante.usuarioId, usuario.id))
		.leftJoin(escuelaProfesional, eq(escuelaProfesional.id, estudiante.escuelaProfesionalId))
		.leftJoin(medico, eq(medico.usuarioId, usuario.id))
		.leftJoin(especialidad, eq(especialidad.id, medico.especialidadId))
		.leftJoin(administrador, eq(administrador.usuarioId, usuario.id));
}

type JoinedRow = Awaited<ReturnType<typeof selectUsers>>[number];

function toRow(row: JoinedRow): UserRow {
	let code: string | null = null;
	let affiliation: UserRow["affiliation"] = { title: "Sin perfil asignado", subtitle: null };
	if (row.role === "student" && row.studentCode) {
		code = row.studentCode;
		affiliation = { title: row.schoolName ?? "", subtitle: row.faculty };
	} else if (row.role === "doctor" && row.cmp) {
		code = row.cmp;
		affiliation = { title: row.specialtyName ?? "", subtitle: `CMP ${row.cmp}` };
	} else if (row.role === "admin" && row.position) {
		affiliation = { title: row.position, subtitle: "Dirección de Bienestar Universitario" };
	}
	return {
		id: row.id,
		fullName: fullNameOf(row.firstNames, row.lastNames),
		initials: initialsOf(row.firstNames, row.lastNames),
		email: row.email,
		dni: row.dni,
		code,
		role: row.role,
		roleLabel: ROLE_LABELS[row.role],
		affiliation,
		status: row.status,
		activationPending: row.activatedAt === null,
		version: row.version,
	};
}

function toDetail(row: JoinedRow): UserDetail {
	const detail: UserDetail = {
		...toRow(row),
		firstNames: row.firstNames,
		lastNames: row.lastNames,
		phone: row.phone,
		statusReason: row.statusReason,
		statusChangedAt: row.statusChangedAt,
		createdAt: row.createdAt,
	};
	if (row.role === "student" && row.studentCode && row.schoolId) {
		detail.studentCode = row.studentCode;
		detail.schoolId = row.schoolId;
	}
	if (row.role === "doctor" && row.cmp && row.specialtyId) {
		detail.cmp = row.cmp;
		detail.specialtyId = row.specialtyId;
	}
	if (row.role === "admin" && row.position) detail.position = row.position;
	return detail;
}

/** Escapa `%`, `_` y `\` para usar el texto en un LIKE con prefijo. */
function likePrefix(value: string): string {
	return `${value.replace(/[\\%_]/g, (char) => `\\${char}`)}%`;
}

function searchCondition(q: string | undefined): SQL | undefined {
	const raw = q?.trim();
	if (!raw) return undefined;
	const digits = likePrefix(raw);
	const text = likePrefix(normalizeSearchTerm(raw));
	return sql`(${usuario.dni} LIKE ${digits} ESCAPE '\\' OR ${estudiante.studentCode} LIKE ${digits} ESCAPE '\\' OR ${medico.cmp} LIKE ${digits} ESCAPE '\\' OR ${usuario.searchText} LIKE ${text} ESCAPE '\\')`;
}

export async function listUsers(db: Db, query: ListUsersQuery) {
	const search = searchCondition(query.q);
	const countRows = await db
		.select({ role: usuario.role, total: count() })
		.from(usuario)
		.leftJoin(estudiante, eq(estudiante.usuarioId, usuario.id))
		.leftJoin(medico, eq(medico.usuarioId, usuario.id))
		.where(search)
		.groupBy(usuario.role);
	const counts = { all: 0, student: 0, doctor: 0, admin: 0 };
	for (const row of countRows) {
		counts[row.role] = row.total;
		counts.all += row.total;
	}
	const total = query.role ? counts[query.role] : counts.all;
	const where = and(search, query.role ? eq(usuario.role, query.role) : undefined);
	const rows = await selectUsers(db)
		.where(where)
		.orderBy(asc(usuario.searchText), asc(usuario.id))
		.limit(PAGE_SIZE)
		.offset((query.page - 1) * PAGE_SIZE);
	return { items: rows.map(toRow), meta: pageMeta(query.page, total), counts };
}

export async function getUserDetail(db: Db, id: string): Promise<UserDetail> {
	const [row] = await selectUsers(db).where(eq(usuario.id, id)).limit(1);
	if (!row) throw new AppError("NOT_FOUND");
	return toDetail(row);
}

// ---------------------------------------------------------------------------------------------
// Validaciones de catálogos y unicidad
// ---------------------------------------------------------------------------------------------

async function assertCatalogs(db: Db, input: { schoolId?: string; specialtyId?: string }) {
	const fields: Record<string, string> = {};
	if (input.schoolId) {
		const school = await db.query.escuelaProfesional.findFirst({ where: eq(escuelaProfesional.id, input.schoolId) });
		if (!school) fields.schoolId = "Selecciona una escuela profesional válida.";
	}
	if (input.specialtyId) {
		const specialty = await db.query.especialidad.findFirst({ where: eq(especialidad.id, input.specialtyId) });
		if (!specialty) fields.specialtyId = "Selecciona una especialidad válida.";
		else if (!specialty.bookable) fields.specialtyId = "Esta especialidad no admite médicos con citas.";
	}
	if (Object.keys(fields).length > 0) throw new AppError("VALIDATION_ERROR", { fields });
}

const DUPLICATE_MESSAGES = {
	email: "Ya existe un usuario con este correo.",
	dni: "Ya existe un usuario con este DNI.",
	studentCode: "Ya existe un estudiante con este código.",
	cmp: "Ya existe un médico con este número CMP.",
} as const;

async function assertUnique(
	db: Db,
	input: { email?: string; dni?: string; studentCode?: string; cmp?: string },
	exceptUserId?: string,
) {
	const fields: Record<string, string> = {};
	const other = (column: SQL | ReturnType<typeof eq>) => (exceptUserId ? and(column, ne(usuario.id, exceptUserId)) : column);
	if (input.email && (await db.select({ id: usuario.id }).from(usuario).where(other(eq(usuario.email, input.email))).limit(1)).length)
		fields.email = DUPLICATE_MESSAGES.email;
	if (input.dni && (await db.select({ id: usuario.id }).from(usuario).where(other(eq(usuario.dni, input.dni))).limit(1)).length)
		fields.dni = DUPLICATE_MESSAGES.dni;
	if (input.studentCode) {
		const found = await db
			.select({ id: estudiante.usuarioId })
			.from(estudiante)
			.where(and(eq(estudiante.studentCode, input.studentCode), exceptUserId ? ne(estudiante.usuarioId, exceptUserId) : undefined))
			.limit(1);
		if (found.length) fields.studentCode = DUPLICATE_MESSAGES.studentCode;
	}
	if (input.cmp) {
		const found = await db
			.select({ id: medico.usuarioId })
			.from(medico)
			.where(and(eq(medico.cmp, input.cmp), exceptUserId ? ne(medico.usuarioId, exceptUserId) : undefined))
			.limit(1);
		if (found.length) fields.cmp = DUPLICATE_MESSAGES.cmp;
	}
	if (Object.keys(fields).length > 0) throw new AppError("DUPLICATE_VALUE", { fields });
}

/** Una carrera entre dos altas puede violar un UNIQUE dentro del batch: se responde 409. */
async function runUnique<T>(work: () => Promise<T>): Promise<T> {
	try {
		return await work();
	} catch (error) {
		const message = String((error as Error)?.message ?? "") + String((error as { cause?: Error })?.cause?.message ?? "");
		if (/UNIQUE constraint failed/i.test(message)) throw new AppError("DUPLICATE_VALUE");
		throw error;
	}
}

type Statement = BatchItem<"sqlite">;

/** Las consultas del constructor de Drizzle saben compilarse (`toSQL`), aunque su tipo de batch no lo declare. */
const compilable = (statements: Statement[]) => statements as unknown as SqlStatement[];

/** Condición de la guarda: el usuario no cambió desde que se leyó. */
const sameUserVersion = (id: string, version: number) =>
	sql`EXISTS (SELECT 1 FROM usuario WHERE id = ${id} AND version = ${version})`;

async function runAll(db: Db, statements: Statement[]) {
	const [first, ...rest] = statements;
	return db.batch([first!, ...rest]);
}

// ---------------------------------------------------------------------------------------------
// Alta
// ---------------------------------------------------------------------------------------------

export async function createUser(
	db: Db,
	{ input, actorId, baseUrl, now }: { input: CreateUserInput; actorId: string; baseUrl: string; now: number },
): Promise<UserDetail> {
	await assertCatalogs(db, {
		schoolId: input.role === "student" ? input.schoolId : undefined,
		specialtyId: input.role === "doctor" ? input.specialtyId : undefined,
	});
	await assertUnique(db, {
		email: input.email,
		dni: input.dni,
		studentCode: input.role === "student" ? input.studentCode : undefined,
		cmp: input.role === "doctor" ? input.cmp : undefined,
	});

	const id = crypto.randomUUID();
	const statements: Statement[] = [
		db.insert(usuario).values({
			id,
			email: input.email,
			role: input.role,
			status: "active",
			firstNames: input.firstNames,
			lastNames: input.lastNames,
			dni: input.dni,
			phone: input.phone ?? null,
			searchText: searchTextOf(input.firstNames, input.lastNames),
			createdAt: now,
			createdBy: actorId,
			updatedAt: now,
		}),
	];
	if (input.role === "student")
		statements.push(db.insert(estudiante).values({ usuarioId: id, studentCode: input.studentCode, escuelaProfesionalId: input.schoolId }));
	if (input.role === "doctor")
		statements.push(db.insert(medico).values({ usuarioId: id, cmp: input.cmp, especialidadId: input.specialtyId }));
	if (input.role === "admin") statements.push(db.insert(administrador).values({ usuarioId: id, position: input.position }));

	const link = await buildLink(db, id, "activation", { now, createdBy: actorId });
	const email = activationEmail({ baseUrl, token: link.token, fullName: `${input.firstNames} ${input.lastNames}` });
	statements.push(
		...link.statements,
		new OutboxEmailSender(db).buildStatement({ to: input.email, userId: id, ...email }, now).statement,
		buildEventStatement(db, "USER_CREATED", { target: id, actor: actorId, detail: { role: input.role }, at: now }),
		buildEventStatement(db, "ACTIVATION_LINK_SENT", { target: id, actor: actorId, at: now }),
	);
	await runUnique(() => runAll(db, statements));
	return getUserDetail(db, id);
}

// ---------------------------------------------------------------------------------------------
// Edición
// ---------------------------------------------------------------------------------------------

const ROLE_FIELDS: Record<Role, readonly (keyof UpdateUserInput)[]> = {
	student: ["studentCode", "schoolId"],
	doctor: ["cmp", "specialtyId"],
	admin: ["position"],
};
const ALL_ROLE_FIELDS = ["studentCode", "schoolId", "cmp", "specialtyId", "position"] as const;

export async function updateUser(
	db: Db,
	{ id, input, actorId, now }: { id: string; input: UpdateUserInput; actorId: string; now: number },
): Promise<UserDetail> {
	const current = await getUserDetail(db, id);

	const foreign = ALL_ROLE_FIELDS.filter((field) => input[field] !== undefined && !ROLE_FIELDS[current.role].includes(field));
	if (foreign.length > 0) {
		throw new AppError("VALIDATION_ERROR", {
			fields: Object.fromEntries(foreign.map((field) => [field, "Este dato no corresponde al rol del usuario."])),
		});
	}
	if (input.version !== current.version) throw new AppError("VERSION_CONFLICT");

	// Solo los campos que cambian.
	const changed = (Object.keys(input) as (keyof UpdateUserInput)[]).filter(
		(key) => key !== "version" && key !== "confirmedAppointmentIds" && input[key] !== undefined && input[key] !== current[key as keyof UserDetail],
	);
	if (changed.length === 0) return current;

	await assertCatalogs(db, {
		schoolId: changed.includes("schoolId") ? input.schoolId : undefined,
		specialtyId: changed.includes("specialtyId") ? input.specialtyId : undefined,
	});
	await assertUnique(
		db,
		{
			email: changed.includes("email") ? input.email : undefined,
			dni: changed.includes("dni") ? input.dni : undefined,
			studentCode: changed.includes("studentCode") ? input.studentCode : undefined,
			cmp: changed.includes("cmp") ? input.cmp : undefined,
		},
		id,
	);

	const firstNames = input.firstNames ?? current.firstNames;
	const lastNames = input.lastNames ?? current.lastNames;
	const statements: Statement[] = [
		db
			.update(usuario)
			.set({
				firstNames,
				lastNames,
				dni: input.dni ?? current.dni,
				email: input.email ?? current.email,
				phone: input.phone !== undefined ? input.phone : current.phone,
				searchText: searchTextOf(firstNames, lastNames),
				version: sql`${usuario.version} + 1`,
				updatedAt: now,
			})
			.where(and(eq(usuario.id, id), eq(usuario.version, input.version)))
			.returning({ id: usuario.id }),
	];
	if (current.role === "student" && (changed.includes("studentCode") || changed.includes("schoolId")))
		statements.push(
			db
				.update(estudiante)
				.set({ studentCode: input.studentCode ?? current.studentCode, escuelaProfesionalId: input.schoolId ?? current.schoolId })
				.where(eq(estudiante.usuarioId, id)),
		);
	if (current.role === "doctor" && (changed.includes("cmp") || changed.includes("specialtyId")))
		statements.push(
			db
				.update(medico)
				.set({ cmp: input.cmp ?? current.cmp, especialidadId: input.specialtyId ?? current.specialtyId })
				.where(eq(medico.usuarioId, id)),
		);
	if (current.role === "admin" && changed.includes("position"))
		statements.push(db.update(administrador).set({ position: input.position }).where(eq(administrador.usuarioId, id)));
	statements.push(buildEventStatement(db, "USER_UPDATED", { target: id, actor: actorId, detail: { fields: changed }, at: now }));

	if (current.role === "doctor" && changed.includes("specialtyId")) {
		// FR-012: sus programaciones se dan de baja y sus bloques futuros dejan de ofrecerse.
		await runUnique(() =>
			runWithAffected(db, {
				condition: sql`c.medico_id = ${id}`,
				confirmedAppointmentIds: input.confirmedAppointmentIds,
				reason: "El médico cambió de especialidad.",
				leavingDoctorId: id,
				actorId,
				now,
				unchanged: sameUserVersion(id, input.version),
				onChanged: () => new AppError("VERSION_CONFLICT"),
				statements: [
					...compilable(statements),
					sql`UPDATE horario_atencion SET deactivated_at = ${now}, version = version + 1, updated_at = ${now}
						WHERE medico_id = ${id} AND deactivated_at IS NULL`,
					sql`UPDATE bloque_horario SET retired_at = ${now} WHERE medico_id = ${id} AND retired_at IS NULL AND starts_at > ${now}`,
				],
			}),
		);
		return getUserDetail(db, id);
	}
	const results = await runUnique(() => runAll(db, statements));
	if ((results[0] as unknown[]).length === 0) throw new AppError("VERSION_CONFLICT");
	return getUserDetail(db, id);
}

// ---------------------------------------------------------------------------------------------
// Estado
// ---------------------------------------------------------------------------------------------

export async function changeUserStatus(
	db: Db,
	{ userId, actorId, input, now }: { userId: string; actorId: string; input: ChangeStatusInput; now: number },
): Promise<UserDetail> {
	const current = await getUserDetail(db, userId);
	if (userId === actorId) throw new AppError("SELF_STATUS_CHANGE_FORBIDDEN");
	if (input.version !== current.version) throw new AppError("VERSION_CONFLICT");

	if (current.role === "admin" && current.status === "active" && input.status !== "active") {
		const [others] = await db
			.select({ total: count() })
			.from(usuario)
			.where(and(eq(usuario.role, "admin"), eq(usuario.status, "active"), ne(usuario.id, userId)));
		if (!others || others.total === 0) throw new AppError("LAST_ACTIVE_ADMIN");
	}

	const reason = input.status === "active" ? null : input.reason;
	const statements: Statement[] = [
		db
			.update(usuario)
			.set({
				status: input.status,
				statusReason: reason,
				statusChangedAt: now,
				version: sql`${usuario.version} + 1`,
				updatedAt: now,
			})
			.where(and(eq(usuario.id, userId), eq(usuario.version, input.version)))
			.returning({ id: usuario.id }),
	];
	if (input.status !== "active") {
		statements.push(revokeAllStatement(db, userId, input.status === "suspended" ? "account_suspended" : "account_inactive", now));
	}
	statements.push(
		buildEventStatement(db, "USER_STATUS_CHANGED", {
			target: userId,
			actor: actorId,
			detail: reason ? { from: current.status, to: input.status, reason } : { from: current.status, to: input.status },
			at: now,
		}),
	);
	if (current.role === "doctor" && input.status !== "active") {
		await runWithAffected(db, {
			condition: sql`c.medico_id = ${userId}`,
			leavingDoctorId: userId,
			confirmedAppointmentIds: input.confirmedAppointmentIds,
			reason,
			actorId,
			now,
			unchanged: sameUserVersion(userId, input.version),
			onChanged: () => new AppError("VERSION_CONFLICT"),
			statements: compilable(statements),
		});
		return getUserDetail(db, userId);
	}
	const results = await runAll(db, statements);
	if ((results[0] as unknown[]).length === 0) throw new AppError("VERSION_CONFLICT");
	return getUserDetail(db, userId);
}

// ---------------------------------------------------------------------------------------------
// Enlaces enviados por el administrador
// ---------------------------------------------------------------------------------------------

export async function sendAdminLink(
	db: Db,
	{ userId, actorId, baseUrl, type, now }: { userId: string; actorId: string; baseUrl: string; type: "activation" | "reset"; now: number },
): Promise<void> {
	const user = await db.query.usuario.findFirst({ where: eq(usuario.id, userId) });
	if (!user) throw new AppError("NOT_FOUND");
	if (type === "activation" && user.activatedAt !== null) throw new AppError("ALREADY_ACTIVATED");

	const link = await buildLink(db, userId, type, { now, createdBy: actorId });
	const template = type === "activation" ? activationEmail : resetEmail;
	const email = template({ baseUrl, token: link.token, fullName: `${user.firstNames} ${user.lastNames}` });
	const event: EventType = type === "activation" ? "ACTIVATION_LINK_SENT" : "RESET_LINK_SENT_BY_ADMIN";
	await runAll(db, [
		...link.statements,
		new OutboxEmailSender(db).buildStatement({ to: user.email, userId, ...email }, now).statement,
		buildEventStatement(db, event, { target: userId, actor: actorId, at: now }),
	]);
}

// ---------------------------------------------------------------------------------------------
// Historial de eventos de un usuario (FR-034a)
// ---------------------------------------------------------------------------------------------

export async function listSecurityEvents(db: Db, userId: string, page: number) {
	const exists = await db.query.usuario.findFirst({ columns: { id: true }, where: eq(usuario.id, userId) });
	if (!exists) throw new AppError("NOT_FOUND");
	const actor = alias(usuario, "actor");
	const [totalRow] = await db.select({ total: count() }).from(eventoSeguridad).where(eq(eventoSeguridad.targetUsuarioId, userId));
	const rows = await db
		.select({
			id: eventoSeguridad.id,
			type: eventoSeguridad.type,
			occurredAt: eventoSeguridad.occurredAt,
			detail: eventoSeguridad.detail,
			actorId: actor.id,
			actorFirstNames: actor.firstNames,
			actorLastNames: actor.lastNames,
		})
		.from(eventoSeguridad)
		.leftJoin(actor, eq(actor.id, eventoSeguridad.actorUsuarioId))
		.where(eq(eventoSeguridad.targetUsuarioId, userId))
		.orderBy(desc(eventoSeguridad.occurredAt), desc(eventoSeguridad.id))
		.limit(PAGE_SIZE)
		.offset((page - 1) * PAGE_SIZE);
	return {
		items: rows.map((row) => ({
			id: row.id,
			type: row.type,
			typeLabel: eventLabel(row.type),
			occurredAt: row.occurredAt,
			actor:
				row.actorId && row.actorFirstNames !== null && row.actorLastNames !== null
					? { id: row.actorId, fullName: fullNameOf(row.actorFirstNames, row.actorLastNames) }
					: null,
			detail: describeEvent(row.type, parseDetail(row.detail)),
		})),
		meta: pageMeta(page, totalRow?.total ?? 0),
	};
}
