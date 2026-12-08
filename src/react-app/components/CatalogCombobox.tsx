/** Buscador con lista sobre un catálogo en memoria (patrón ARIA combobox; FR-012). */
import { normalizeSearchTerm } from "@shared/search";
import { Search } from "lucide-react";
import { useId, useState, type KeyboardEvent } from "react";
import { cn } from "../lib/cn";
import { TextField } from "./TextField";

export interface CatalogOption {
	value: string;
	label: string;
	/** Se muestra, pero no se puede elegir. */
	disabled?: boolean;
}

// shortcut: muestra las primeras 20 coincidencias, paginar si el catálogo crece mucho
const SHOWN = 20;

export function CatalogCombobox({
	label,
	options,
	value,
	onChange,
	error,
	required,
}: {
	label: string;
	options: CatalogOption[];
	value: string | undefined;
	onChange: (value: string | undefined) => void;
	error?: string;
	required?: boolean;
}) {
	const listId = useId();
	/** `null`: no se está buscando y se muestra lo elegido. */
	const [query, setQuery] = useState<string | null>(null);
	const [open, setOpen] = useState(false);
	const [active, setActive] = useState(-1);
	const selected = options.find((option) => option.value === value);
	const term = normalizeSearchTerm(query ?? "");
	const matches = options.filter((option) => normalizeSearchTerm(option.label).includes(term)).slice(0, SHOWN);

	function close() {
		setOpen(false);
		setActive(-1);
		setQuery(null);
	}

	function choose(option: CatalogOption) {
		if (option.disabled) return;
		onChange(option.value);
		close();
	}

	function onKeyDown(event: KeyboardEvent<HTMLInputElement>) {
		if (event.key === "ArrowDown" || event.key === "ArrowUp") {
			event.preventDefault();
			setOpen(true);
			if (!matches.length) return;
			const step = event.key === "ArrowDown" ? 1 : -1;
			setActive((current) => (current < 0 && step < 0 ? matches.length - 1 : (current + step + matches.length) % matches.length));
		} else if (event.key === "Enter" && open) {
			event.preventDefault();
			const option = matches[active];
			if (option) choose(option);
		} else if (event.key === "Escape") {
			close();
		}
	}

	return (
		<div className="relative">
			<TextField
				label={label}
				role="combobox"
				aria-expanded={open}
				aria-controls={listId}
				aria-autocomplete="list"
				aria-activedescendant={open && active >= 0 ? `${listId}-${active}` : undefined}
				autoComplete="off"
				required={required}
				error={error}
				leadingIcon={<Search className="size-4" />}
				value={query ?? selected?.label ?? ""}
				onChange={(event) => {
					setQuery(event.target.value);
					setOpen(true);
					setActive(-1);
					if (!event.target.value) onChange(undefined);
				}}
				onKeyDown={onKeyDown}
				onBlur={close}
			/>
			<ul
				id={listId}
				role="listbox"
				aria-label={label}
				hidden={!open || matches.length === 0}
				className="absolute z-20 mt-1 max-h-60 w-full overflow-y-auto rounded-lg bg-superficie py-1 shadow-card ring-1 ring-texto/15"
			>
				{matches.map((option, index) => (
					// El teclado lo maneja el campo (aria-activedescendant).
					// eslint-disable-next-line jsx-a11y/click-events-have-key-events
					<li
						key={option.value}
						id={`${listId}-${index}`}
						role="option"
						aria-selected={index === active}
						aria-disabled={option.disabled || undefined}
						// Evita que el campo pierda el foco antes del clic.
						onMouseDown={(event) => event.preventDefault()}
						onClick={() => choose(option)}
						className={cn(
							"px-3 py-2 text-sm",
							option.disabled ? "cursor-not-allowed text-texto-secundario" : "cursor-pointer text-texto",
							index === active && "bg-chip-rosa",
						)}
					>
						{option.label}
					</li>
				))}
			</ul>
			{open && matches.length === 0 && (
				<p role="status" className="mt-1 text-sm text-texto-secundario">
					Sin coincidencias en el catálogo
				</p>
			)}
		</div>
	);
}
