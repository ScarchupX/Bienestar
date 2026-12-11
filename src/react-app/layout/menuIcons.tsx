import {
	BarChart3,
	CalendarClock,
	CalendarDays,
	ClipboardList,
	FileHeart,
	FileText,
	Gavel,
	LayoutDashboard,
	Mail,
	Pill,
	ShieldPlus,
	UserCog,
	Users,
	type LucideIcon,
} from "lucide-react";
import type { MenuIcon } from "@shared/roles";

export const MENU_ICONS: Record<MenuIcon, LucideIcon> = {
	home: LayoutDashboard,
	appointments: CalendarDays,
	schedules: CalendarClock,
	"clinical-history": FileHeart,
	prescriptions: FileText,
	agenda: ClipboardList,
	"admin-panel": ShieldPlus,
	users: Users,
	mail: Mail,
	penalties: Gavel,
	pharmacy: Pill,
	reports: BarChart3,
	profile: UserCog,
};
