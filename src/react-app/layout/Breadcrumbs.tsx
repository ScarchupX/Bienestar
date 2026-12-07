import { Link } from "react-router";

export interface Crumb {
	label: string;
	to?: string;
}

/** Migas de pan de la barra superior (FR-013). */
export function Breadcrumbs({ items }: { items: Crumb[] }) {
	return (
		<nav aria-label="Migas de pan" className="min-w-0">
			<ol className="flex flex-wrap items-center gap-1 text-sm text-texto-secundario">
				{items.map((item, index) => {
					const isLast = index === items.length - 1;
					return (
						<li key={`${item.label}-${index}`} className="flex items-center gap-1">
							{index > 0 && <span aria-hidden="true">/</span>}
							{item.to && !isLast ? (
								<Link to={item.to} className="font-medium text-texto hover:underline">
									{item.label}
								</Link>
							) : (
								<span aria-current={isLast ? "page" : undefined}>{item.label}</span>
							)}
						</li>
					);
				})}
			</ol>
		</nav>
	);
}
