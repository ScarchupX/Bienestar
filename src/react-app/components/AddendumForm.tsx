/** Nota que se añade a una consulta guardada sin modificarla (FR-019). */
import { addendumSchema } from "@shared/schemas/clinical";
import { fieldErrors } from "@shared/schemas/common";
import { useEffect, useRef, useState } from "react";
import { useAddAddendum } from "../api/clinical";
import { Button } from "./Button";
import { TextAreaField } from "./TextAreaField";
import { useToast } from "./Toast";

export function AddendumForm({ consultationId }: { consultationId: string }) {
	const [open, setOpen] = useState(false);
	const [text, setText] = useState("");
	const [error, setError] = useState<string>();
	const add = useAddAddendum(consultationId);
	const toast = useToast();
	// El botón desaparece al abrir: el foco pasa al texto.
	const textRef = useRef<HTMLTextAreaElement>(null);
	useEffect(() => {
		if (open) textRef.current?.focus();
	}, [open]);

	if (!open) {
		return (
			<Button variant="secondary" onClick={() => setOpen(true)}>
				Agregar adenda
			</Button>
		);
	}

	function submit() {
		const parsed = addendumSchema.safeParse({ text });
		if (!parsed.success) {
			setError(fieldErrors(parsed.error).text);
			return;
		}
		setError(undefined);
		add.mutate(parsed.data, {
			onSuccess: () => {
				toast.show("Adenda agregada.");
				setText("");
				setOpen(false);
			},
		});
	}

	return (
		<div className="space-y-2">
			<TextAreaField
				label="Texto de la adenda"
				required
				ref={textRef}
				maxLength={1000}
				value={text}
				error={error}
				hint="Queda con tu nombre y la fecha; no se puede editar ni borrar."
				onChange={(event) => setText(event.target.value)}
			/>
			{add.isError && (
				<p role="alert" className="rounded-lg bg-chip-alerta px-3 py-2 text-sm text-guinda-800">
					{add.error.message}
				</p>
			)}
			<div className="flex flex-wrap gap-2">
				<Button loading={add.isPending} onClick={submit}>
					Guardar adenda
				</Button>
				<Button variant="secondary" onClick={() => setOpen(false)}>
					Cancelar
				</Button>
			</div>
		</div>
	);
}
