import type { ReactNode } from "react";

/** Estado vacío con mensaje y acción opcional. */
export function EmptyState({
	title,
	description,
	icon,
	action,
}: {
	title: string;
	description?: string;
	icon?: ReactNode;
	action?: ReactNode;
}) {
	return (
		<div className="flex flex-col items-center gap-2 px-4 py-10 text-center">
			{icon && (
				<span className="text-texto-secundario" aria-hidden="true">
					{icon}
				</span>
			)}
			<p className="font-serif text-lg font-semibold text-texto">{title}</p>
			{description && <p className="max-w-md text-sm text-texto-secundario">{description}</p>}
			{action}
		</div>
	);
}
