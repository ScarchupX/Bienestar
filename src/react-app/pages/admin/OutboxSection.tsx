/** Bandeja de correo simulada (FR-023): los correos del sistema quedan aquí en local y demo. */
import { formatDateTime } from "@shared/datetime";
import { Inbox, Link2, Mail } from "lucide-react";
import { Fragment, useState } from "react";
import { useOutbox, useOutboxMessage, type OutboxItem } from "../../api/admin";
import { DataTable, type Column } from "../../components/DataTable";
import { Dialog } from "../../components/Dialog";
import { EmptyState } from "../../components/EmptyState";
import { Pagination } from "../../components/Pagination";

/** Muestra el cuerpo con las URL como enlaces. */
function BodyText({ text }: { text: string }) {
	const parts = text.split(/(https?:\/\/\S+)/g);
	return (
		<p className="text-sm leading-relaxed whitespace-pre-wrap text-texto">
			{parts.map((part, index) =>
				/^https?:\/\//.test(part) ? (
					<a key={index} href={part} target="_blank" rel="noreferrer" className="break-all font-medium text-guinda-700 underline">
						{part}
						<span className="sr-only"> (se abre en una pestaña nueva)</span>
					</a>
				) : (
					<Fragment key={index}>{part}</Fragment>
				),
			)}
		</p>
	);
}

function MessageDialog({ item, onClose }: { item: OutboxItem | null; onClose: () => void }) {
	const message = useOutboxMessage(item?.id ?? null);
	return (
		<Dialog open={item !== null} size="lg" title={item?.subject ?? ""} description={item ? `Para: ${item.toEmail}` : undefined} onClose={onClose}>
			{item?.containsLink && (
				<p className="mb-4 rounded-lg bg-advertencia-fondo px-4 py-3 text-sm text-advertencia-texto">
					Este mensaje contiene un enlace de acceso: su apertura queda registrada en el historial del usuario.
				</p>
			)}
			{message.isPending ? (
				<p role="status" className="text-texto-secundario">
					Cargando mensaje…
				</p>
			) : message.isError ? (
				<p role="alert" className="text-rojo-600">
					{message.error.message}
				</p>
			) : (
				<BodyText text={message.data.bodyText} />
			)}
		</Dialog>
	);
}

export function OutboxSection() {
	const [page, setPage] = useState(1);
	const [open, setOpen] = useState<OutboxItem | null>(null);
	const outbox = useOutbox(page);

	const columns: Column<OutboxItem>[] = [
		{ key: "to", header: "Destinatario", render: (item) => <span className="break-all">{item.toEmail}</span> },
		{
			key: "subject",
			header: "Asunto",
			render: (item) => (
				<button type="button" onClick={() => setOpen(item)} className="flex items-center gap-2 text-left font-medium text-guinda-700 hover:underline">
					{item.containsLink && <Link2 className="size-4 shrink-0" aria-label="Contiene enlace" />}
					{item.subject}
				</button>
			),
		},
		{ key: "date", header: "Fecha", render: (item) => formatDateTime(item.createdAt) },
	];

	return (
		<section
			id="correo-simulado"
			aria-labelledby="correo-simulado-titulo"
			className="scroll-mt-24 rounded-card bg-superficie p-5 shadow-card sm:p-6"
		>
			<div className="flex gap-3">
				<Mail className="mt-1 size-6 shrink-0 text-guinda-700" aria-hidden="true" />
				<div>
					<h2 id="correo-simulado-titulo" className="font-serif text-2xl font-bold text-texto">
						Bandeja de correo simulada
					</h2>
					<p className="mt-1 text-sm text-texto-secundario">
						En este entorno los correos no se envían: quedan aquí. Abrir un mensaje con enlace queda registrado.
					</p>
				</div>
			</div>
			<div className="mt-4">
				{outbox.isError ? (
					<p role="alert" className="text-rojo-600">
						{outbox.error.message}
					</p>
				) : (
					<>
						<DataTable
							caption="Correos simulados"
							columns={columns}
							rows={outbox.data?.items ?? []}
							rowKey={(item) => item.id}
							busy={outbox.isFetching}
							empty={
								outbox.isPending ? (
									<p role="status" className="px-4 py-8 text-center text-texto-secundario">
										Cargando bandeja…
									</p>
								) : (
									<EmptyState icon={<Inbox className="size-8" />} title="La bandeja está vacía" />
								)
							}
						/>
						{outbox.data && outbox.data.meta.total > 0 && (
							<Pagination {...outbox.data.meta} onPageChange={setPage} noun="mensajes" />
						)}
					</>
				)}
			</div>
			<MessageDialog item={open} onClose={() => setOpen(null)} />
		</section>
	);
}
