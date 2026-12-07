/**
 * Datos semilla para local y demo. TODOS son ficticios (constitución IV, FR-036): nombres, DNI,
 * códigos y colegiaturas inventados. Las contraseñas son públicas (quickstart.md) y nunca deben
 * existir en producción.
 */

export interface SeedSpecialty {
	id: string;
	name: string;
	description: string;
	scheduleInfo: string;
	bookable: boolean;
	/** Máscara de días (lun=1 … dom=64) y minutos de atención en hora de Lima. */
	weekdays: number;
	opensMinute: number;
	closesMinute: number;
}

export interface SeedSchool {
	id: string;
	name: string;
	faculty: string;
}

interface SeedUserBase {
	id: string;
	email: string;
	firstNames: string;
	lastNames: string;
	dni: string;
	phone: string | null;
	password: string;
}

export type SeedUser =
	| (SeedUserBase & { role: "admin"; position: string })
	| (SeedUserBase & { role: "doctor"; cmp: string; especialidadId: string })
	| (SeedUserBase & { role: "student"; studentCode: string; escuelaProfesionalId: string });

/** Contraseñas de demostración (quickstart.md). */
export const DEMO_PASSWORDS = {
	admin: "Demo2026admin",
	doctor: "Demo2026medico",
	student: "Demo2026estudiante",
} as const;

/** Fecha fija de creación de los datos semilla: 01/03/2026 08:00 en Lima (13:00 UTC). */
export const SEED_CREATED_AT = Date.UTC(2026, 2, 1, 13, 0, 0);

export const SPECIALTIES: SeedSpecialty[] = [
	{
		id: "esp-medicina-general",
		name: "Medicina General",
		description: "Consulta médica general, evaluación y derivación.",
		scheduleInfo: "Lun–Vie 08:00–18:00",
		weekdays: 31,
		opensMinute: 480,
		closesMinute: 1080,
		bookable: true,
	},
	{
		id: "esp-odontologia",
		name: "Odontología",
		description: "Evaluación, prevención y tratamiento de salud bucal.",
		scheduleInfo: "Lun–Vie 08:00–16:00",
		weekdays: 31,
		opensMinute: 480,
		closesMinute: 960,
		bookable: true,
	},
	{
		id: "esp-psicologia",
		name: "Psicología y Psicopedagogía",
		description: "Orientación psicológica y acompañamiento académico.",
		scheduleInfo: "Lun–Sáb 08:30–17:00",
		weekdays: 63,
		opensMinute: 510,
		closesMinute: 1020,
		bookable: true,
	},
	{
		id: "esp-nutricion",
		name: "Nutrición y Dietética",
		description: "Evaluación nutricional y planes de alimentación.",
		scheduleInfo: "Lun, Mié, Vie 09:00–13:00",
		weekdays: 21,
		opensMinute: 540,
		closesMinute: 780,
		bookable: true,
	},
	{
		id: "esp-topico",
		name: "Tópico de Urgencias",
		description: "Atención inmediata de urgencias leves, sin cita previa.",
		scheduleInfo: "Todos los días, 24 h, sin cita",
		weekdays: 127,
		opensMinute: 0,
		closesMinute: 1440,
		bookable: false,
	},
];

const FIMGC = "Facultad de Ingeniería de Minas, Geología y Civil";
const FCS = "Facultad de Ciencias de la Salud";
const FCEAC = "Facultad de Ciencias Económicas, Administrativas y Contables";

export const SCHOOLS: SeedSchool[] = [
	{ id: "esc-sistemas", name: "Ingeniería de Sistemas", faculty: FIMGC },
	{ id: "esc-civil", name: "Ingeniería Civil", faculty: FIMGC },
	{ id: "esc-minas", name: "Ingeniería de Minas", faculty: FIMGC },
	{ id: "esc-medicina", name: "Medicina Humana", faculty: FCS },
	{ id: "esc-enfermeria", name: "Enfermería", faculty: FCS },
	{ id: "esc-obstetricia", name: "Obstetricia", faculty: FCS },
	{ id: "esc-derecho", name: "Derecho", faculty: "Facultad de Derecho y Ciencia Política" },
	{ id: "esc-contabilidad", name: "Contabilidad y Auditoría", faculty: FCEAC },
	{ id: "esc-administracion", name: "Administración de Empresas", faculty: FCEAC },
	{ id: "esc-educacion-inicial", name: "Educación Inicial", faculty: "Facultad de Ciencias de la Educación" },
	{ id: "esc-biologia", name: "Biología", faculty: "Facultad de Ciencias Biológicas" },
];

const ADMIN: SeedUser = {
	id: "usr-admin-demo",
	role: "admin",
	email: "admin.demo@unsch.edu.pe",
	firstNames: "Rosa Elena",
	lastNames: "Ficticia Demo",
	dni: "70000001",
	phone: "900000001",
	password: DEMO_PASSWORDS.admin,
	position: "Administradora del sistema",
};

const DOCTORS: SeedUser[] = [
	["general", "esp-medicina-general", "Carlos Alberto", "Mendoza Prueba", "10001"],
	["odontologia", "esp-odontologia", "Lucía Fernanda", "Quispe Ejemplo", "10002"],
	["psicologia", "esp-psicologia", "Jorge Luis", "Huamán Ficticio", "10003"],
	["nutricion", "esp-nutricion", "María Isabel", "Torres Demo", "10004"],
].map(([slug, especialidadId, firstNames, lastNames, cmp], index) => ({
	id: `usr-medico-${slug}`,
	role: "doctor" as const,
	email: `medico.${slug}.demo@unsch.edu.pe`,
	firstNames: firstNames!,
	lastNames: lastNames!,
	dni: `7100000${index + 1}`,
	phone: `91000000${index + 1}`,
	password: DEMO_PASSWORDS.doctor,
	cmp: cmp!,
	especialidadId: especialidadId!,
}));

const STUDENT_NAMES: [string, string][] = [
	["Diego Ángel", "Prueba Ejemplo"],
	["Ana Lucía", "Ficticia Ramos"],
	["Pedro Pablo", "Demo Cárdenas"],
	["Carmen Rosa", "Inventada Flores"],
	["José Miguel", "Ejemplo Gutiérrez"],
	["Sofía Valeria", "Prueba Sánchez"],
	["Luis Fernando", "Ficticio Palomino"],
	["Gabriela", "Demo Ayala"],
	["Ricardo Andrés", "Ejemplo Núñez"],
	["Valentina", "Prueba Zúñiga"],
];

const STUDENTS: SeedUser[] = STUDENT_NAMES.map(([firstNames, lastNames], index) => {
	const n = index + 1;
	return {
		id: `usr-estudiante-${n}`,
		role: "student" as const,
		email: `estudiante${n}.demo@unsch.edu.pe`,
		firstNames,
		lastNames,
		dni: `72${String(n).padStart(6, "0")}`,
		phone: n % 3 === 0 ? null : `92${String(n).padStart(7, "0")}`,
		password: DEMO_PASSWORDS.student,
		studentCode: `2026${String(n).padStart(4, "0")}`,
		escuelaProfesionalId: SCHOOLS[index % SCHOOLS.length]!.id,
	};
});

export const USERS: SeedUser[] = [ADMIN, ...DOCTORS, ...STUDENTS];
