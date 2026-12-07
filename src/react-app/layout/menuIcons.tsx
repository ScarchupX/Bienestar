import {
	CalendarClock,
	CalendarDays,
	ClipboardList,
	FileHeart,
	FileText,
	LayoutDashboard,
	ShieldPlus,
	UserCog,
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
	profile: UserCog,
};
