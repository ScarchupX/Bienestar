/** Botón flotante y ventana del asistente virtual (CU-19; FR-016 a FR-023). La conversación vive solo en memoria. */
import { containsPersonalData, HISTORY_MAX, QUESTION_MAX, type AssistantMessage } from "@shared/assistant";
import { ERRORS } from "@shared/errors";
import { MessageCircle } from "lucide-react";
import { useState, type FormEvent } from "react";
import { useAskAssistant } from "../api/assistant";
import { cn } from "../lib/cn";
import { Button } from "./Button";
import { Dialog } from "./Dialog";
import { TextField } from "./TextField";

function Bubble({ message }: { message: AssistantMessage }) {
	const mine = message.role === "user";
	return (
		<div
			// La última se deja a la vista (jsdom no implementa scrollIntoView).
			ref={(node) => node?.scrollIntoView?.({ block: "nearest" })}
			className={cn("max-w-[85%] rounded-lg px-3 py-2 text-sm", mine ? "ml-auto bg-chip-rosa" : "bg-superficie-sutil")}
		>
			<span className="sr-only">{mine ? "Tú: " : "Asistente: "}</span>
			<p className="break-words whitespace-pre-wrap text-texto">{message.content}</p>
		</div>
	);
}

export function AssistantWidget() {
	const [open, setOpen] = useState(false);
	const [messages, setMessages] = useState<AssistantMessage[]>([]);
	const [question, setQuestion] = useState("");
	const [problem, setProblem] = useState<string | null>(null);
	const ask = useAskAssistant();
	const pending: AssistantMessage | undefined = ask.isPending ? ask.variables.at(-1) : undefined;

	function send(event: FormEvent) {
		event.preventDefault();
		if (ask.isPending) return;
		const content = question.trim();
		if (!content) return setProblem("Escribe tu pregunta.");
		if (containsPersonalData(content)) return setProblem(ERRORS.ASSISTANT_PERSONAL_DATA.message);
		setProblem(null);
		const history: AssistantMessage[] = [...messages, { role: "user" as const, content }].slice(-HISTORY_MAX);
		// El modelo espera que la conversación empiece por el estudiante.
		if (history[0]?.role === "assistant") history.shift();
		ask.mutate(history, {
			onSuccess: ({ answer }) => {
				setMessages((previous) => [...previous, { role: "user", content }, { role: "assistant", content: answer }]);
				setQuestion("");
			},
			onError: (error) => setProblem(error.message),
		});
	}

	return (
		<>
			<button
				type="button"
				aria-haspopup="dialog"
				onClick={() => setOpen(true)}
				className="fixed right-4 bottom-4 z-40 inline-flex items-center gap-2 rounded-full bg-guinda-700 px-4 py-3 font-semibold text-blanco shadow-card hover:bg-guinda-900 print:hidden"
			>
				<MessageCircle className="size-5" aria-hidden="true" />
				Asistente
			</button>
			<Dialog
				open={open}
				variant="side"
				title="Asistente virtual"
				description="Es una inteligencia artificial y puede equivocarse. No escribas datos personales ni de salud."
				onClose={() => setOpen(false)}
				footer={
					<form onSubmit={send} noValidate className="w-full space-y-2">
						{problem && (
							<p role="alert" className="text-sm font-medium text-rojo-600">
								{problem}
							</p>
						)}
						<div className="flex items-end gap-2">
							<TextField
								label="Tu pregunta"
								className="min-w-0 flex-1"
								data-autofocus
								autoComplete="off"
								maxLength={QUESTION_MAX}
								readOnly={ask.isPending}
								value={question}
								onChange={(event) => setQuestion(event.target.value)}
							/>
							<Button type="submit" loading={ask.isPending} className="py-3">
								Enviar
							</Button>
						</div>
					</form>
				}
			>
				<div role="log" aria-live="polite" aria-label="Conversación" className="space-y-3">
					{messages.length === 0 && !pending && (
						<p className="text-sm text-texto-secundario">
							Pregúntame cómo reservar, cancelar o reprogramar una cita, los horarios o el reglamento.
						</p>
					)}
					{messages.map((message, index) => (
						<Bubble key={index} message={message} />
					))}
					{pending && (
						<>
							<Bubble message={pending} />
							<p className="text-sm text-texto-secundario">Respondiendo…</p>
						</>
					)}
				</div>
			</Dialog>
		</>
	);
}
