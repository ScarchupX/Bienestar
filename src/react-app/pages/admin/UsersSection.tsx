/** "Gestión de Usuarios, Roles y Permisos Institucionales" (FR-028, 05-panel-admin-farmacia.png). */
import type { Role } from "@shared/roles";
import { Search, UserPlus, UserRoundCog, UserSearch } from "lucide-react";
import { useEffect, useState } from "react";
import { useUsers, type UserRow } from "../../api/admin";
import { Button } from "../../components/Button";
import { DataTable, type Column } from "../../components/DataTable";
import { EmptyState } from "../../components/EmptyState";
import { Pagination } from "../../components/Pagination";
import { StatusChip } from "../../components/StatusChip";
import { Tabs } from "../../components/Tabs";
import { SecurityEventsPanel } from "./SecurityEventsPanel";
import { StatusChangeDialog, type StatusAction } from "./StatusChangeDialog";
import { UserFormDialog } from "./UserFormDialog";
import { UserRowActions } from "./UserRowActions";
import { STATUS_LABELS, STATUS_TONE } from "./labels";

type TabKey = "all" | Role;

const numberFormat = new Intl.NumberFormat("es-PE");

const TAB_LABELS: Record<TabKey, string> = {
	all: "Todos",
	student: "Estudiantes",
	doctor: "Médicos",
	admin: "Administradores",
};

const ROLE_CHIP: Record<Role, "neutral" | "brand" | "danger"> = {
	student: "neutral",
	doctor: "brand",
	admin: "danger",
};

/** Retrasa un valor para no consultar la API en cada tecla. */
function useDebounced<T>(value: T, ms = 300): T {
	const [debounced, setDebounced] = useState(value);
	useEffect(() => {
		const timer = window.setTimeout(() => setDebounced(value), ms);
		return () => window.clearTimeout(timer);
	}, [value, ms]);
	return debounced;
}

export function UsersSection() {
	const [tab, setTab] = useState<TabKey>("all");
	const [search, setSearch] = useState("");
	const [page, setPage] = useState(1);
	const q = useDebounced(search.trim());
	const users = useUsers({ role: tab === "all" ? undefined : tab, q: q || undefined, page });

	const [form, setForm] = useState<{ open: boolean; userId: string | null }>({ open: false, userId: null });
	const [status, setStatus] = useState<{ user: UserRow | null; action: StatusAction }>({ user: null, action: "suspend" });
	const [history, setHistory] = useState<UserRow | null>(null);

	const counts = users.data?.counts;
	const columns: Column<UserRow>[] = [
		{
			key: "name",
			header: "Nombre Completo",
			render: (user) => (
				<div className="flex items-center gap-3">
					<span
						aria-hidden="true"
						className="grid size-10 shrink-0 place-items-center rounded-full bg-chip-rosa text-sm font-semibold text-guinda-700"
					>
						{user.initials}
					</span>
					<div className="min-w-0">
						<p className="font-semibold text-texto">{user.fullName}</p>
						<p className="truncate text-xs text-texto-secundario">{user.email}</p>
					</div>
				</div>
			),
		},
		{
			key: "code",
			header: "DNI / Código UNSCH",
			render: (user) => (
				<div>
					<p className="font-medium text-texto">{user.code ? (user.role === "doctor" ? `CMP-${user.code}` : user.code) : "—"}</p>
					<p className="text-xs text-texto-secundario">DNI: {user.dni}</p>
				</div>
			),
		},
		{
			key: "role",
			header: "Rol Asignado",
			render: (user) => <StatusChip label={user.roleLabel} tone={ROLE_CHIP[user.role]} />,
		},
		{
			key: "affiliation",
			header: "Escuela / Especialidad",
			render: (user) => (
				<div>
					<p className="text-texto">{user.affiliation.title}</p>
					{user.affiliation.subtitle && <p className="text-xs text-texto-secundario">{user.affiliation.subtitle}</p>}
				</div>
			),
		},
		{
			key: "status",
			header: "Estado",
			render: (user) => (
				<div className="flex flex-wrap gap-1">
					<StatusChip label={STATUS_LABELS[user.status]} tone={STATUS_TONE[user.status]} dot />
					{user.activationPending && <StatusChip label="Activación pendiente" tone="warning" />}
				</div>
			),
		},
		{
			key: "actions",
			header: "Acciones",
			className: "md:text-right",
			render: (user) => (
				<UserRowActions
					user={user}
					onEdit={(row) => setForm({ open: true, userId: row.id })}
					onStatus={(row, action) => setStatus({ user: row, action })}
					onHistory={setHistory}
				/>
			),
		},
	];

	return (
		<section id="usuarios" aria-labelledby="usuarios-titulo" className="scroll-mt-24 rounded-card bg-superficie p-5 shadow-card sm:p-6">
			<div className="flex flex-col gap-4 xl:flex-row xl:items-start xl:justify-between">
				<div className="flex gap-3">
					<UserRoundCog className="mt-1 size-6 shrink-0 text-guinda-700" aria-hidden="true" />
					<div>
						<h1 id="usuarios-titulo" className="font-serif text-2xl font-bold text-texto">
							Gestión de Usuarios, Roles y Permisos Institucionales
						</h1>
						<p className="mt-1 text-sm text-texto-secundario">
							Control centralizado del directorio universitario habilitado para los servicios de Bienestar.
						</p>
					</div>
				</div>
				<div className="flex flex-col gap-2 sm:flex-row sm:items-center">
					<label htmlFor="buscar-usuarios" className="sr-only">
						Buscar por DNI, Código o Apellido
					</label>
					<div className="flex items-center gap-2 rounded-lg bg-superficie-sutil px-3 ring-1 ring-texto/15 focus-within:ring-2 focus-within:ring-guinda-700">
						<Search className="size-4 text-texto-secundario" aria-hidden="true" />
						<input
							id="buscar-usuarios"
							type="search"
							value={search}
							onChange={(event) => {
								// Una búsqueda nueva vuelve a la primera página.
								setSearch(event.target.value);
								setPage(1);
							}}
							placeholder="Buscar por DNI, Código o Apellido..."
							maxLength={60}
							className="w-full min-w-0 bg-transparent sm:min-w-56 py-2.5 text-sm text-texto outline-none placeholder:text-texto-secundario"
						/>
					</div>
					<Button
						className="shrink-0 whitespace-nowrap"
						icon={<UserPlus className="size-4" aria-hidden="true" />}
						onClick={() => setForm({ open: true, userId: null })}
					>
						Nuevo Usuario
					</Button>
				</div>
			</div>

			<div className="mt-5">
				<Tabs<TabKey>
					label="Filtrar usuarios por rol"
					value={tab}
					onChange={(key) => {
						setTab(key);
						setPage(1);
					}}
					items={(["all", "student", "doctor", "admin"] as const).map((key) => ({
						key,
						label: `${TAB_LABELS[key]}${counts ? ` (${numberFormat.format(counts[key])})` : ""}`,
					}))}
				/>
			</div>

			<div className="mt-4">
				{users.isError ? (
					<p role="alert" className="rounded-lg bg-chip-alerta px-4 py-3 text-sm text-guinda-800">
						{users.error.message}
					</p>
				) : (
					<>
						<DataTable
							caption="Usuarios del sistema"
							columns={columns}
							rows={users.data?.items ?? []}
							rowKey={(user) => user.id}
							busy={users.isFetching}
							empty={
								users.isPending ? (
									<p role="status" className="px-4 py-8 text-center text-texto-secundario">
										Cargando usuarios…
									</p>
								) : (
									<EmptyState
										icon={<UserSearch className="size-8" />}
										title="Usuario no encontrado"
										description="Revisa el DNI, el código o el apellido, o cambia de pestaña."
									/>
								)
							}
						/>
						{users.data && users.data.meta.total > 0 && <Pagination {...users.data.meta} onPageChange={setPage} />}
					</>
				)}
			</div>

			<UserFormDialog open={form.open} userId={form.userId} onClose={() => setForm({ open: false, userId: null })} />
			<StatusChangeDialog user={status.user} action={status.action} onClose={() => setStatus((s) => ({ ...s, user: null }))} />
			<SecurityEventsPanel user={history} onClose={() => setHistory(null)} />
		</section>
	);
}
