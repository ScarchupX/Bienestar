import { useId, useRef, type KeyboardEvent, type ReactNode } from "react";
import { cn } from "../lib/cn";

export interface TabItem<K extends string> {
	key: K;
	label: ReactNode;
}

export interface TabsProps<K extends string> {
	label: string;
	items: TabItem<K>[];
	value: K;
	onChange: (key: K) => void;
	/** Contenido del panel activo; si se omite, las pestañas solo filtran (tabla de usuarios). */
	children?: ReactNode;
	idPrefix?: string;
	/** "brand": pestaña activa en guinda (prototipo 02-mis-citas). */
	tone?: "neutral" | "brand";
}

/** Pestañas con el patrón ARIA (flechas, Inicio y Fin; activación automática). */
export function Tabs<K extends string>({ label, items, value, onChange, children, idPrefix, tone = "neutral" }: TabsProps<K>) {
	const autoId = useId();
	const prefix = idPrefix ?? autoId;
	const refs = useRef<Array<HTMLButtonElement | null>>([]);

	function onKeyDown(event: KeyboardEvent<HTMLButtonElement>, index: number) {
		const last = items.length - 1;
		let next: number | null = null;
		if (event.key === "ArrowRight") next = index === last ? 0 : index + 1;
		else if (event.key === "ArrowLeft") next = index === 0 ? last : index - 1;
		else if (event.key === "Home") next = 0;
		else if (event.key === "End") next = last;
		if (next === null) return;
		event.preventDefault();
		const item = items[next];
		if (!item) return;
		onChange(item.key);
		refs.current[next]?.focus();
	}

	return (
		<div>
			<div role="tablist" aria-label={label} className="inline-flex flex-wrap gap-1 rounded-lg bg-superficie-sutil p-1">
				{items.map((item, index) => {
					const selected = item.key === value;
					return (
						<button
							key={item.key}
							ref={(el) => {
								refs.current[index] = el;
							}}
							type="button"
							role="tab"
							id={`${prefix}-tab-${item.key}`}
							aria-selected={selected}
							aria-controls={children ? `${prefix}-panel` : undefined}
							tabIndex={selected ? 0 : -1}
							onClick={() => onChange(item.key)}
							onKeyDown={(event) => onKeyDown(event, index)}
							className={cn(
								"rounded-md px-3 py-1.5 text-sm font-semibold",
								!selected && "text-texto-secundario hover:text-texto",
								selected && (tone === "brand" ? "bg-guinda-700 text-blanco shadow-card" : "bg-superficie text-texto shadow-card"),
							)}
						>
							{item.label}
						</button>
					);
				})}
			</div>
			{children && (
				<div
					role="tabpanel"
					id={`${prefix}-panel`}
					aria-labelledby={`${prefix}-tab-${value}`}
					tabIndex={0}
					className="mt-4"
				>
					{children}
				</div>
			)}
		</div>
	);
}
