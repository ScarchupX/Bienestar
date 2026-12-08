/**
 * Autoguardado de la ficha (research R9; FR-016, FR-016a): en serie, 5 s después del primer cambio
 * pendiente y al salir. Lo escrito vive solo en memoria, nunca en el equipo.
 */
import type { AttentionForm, ConsultationDraft } from "@shared/clinical";
import { useEffect, useState } from "react";
import { apiFetch, ApiError } from "../api/client";

const DELAY_MS = 5000;

export interface DraftState {
	/** "blocked": el servidor ya no admite guardar (otra pestaña, o la cita cambió). */
	status: "saved" | "pending" | "offline" | "blocked";
	savedAt: number | null;
	message: string | null;
}

class DraftSaver {
	readonly editorId = crypto.randomUUID();
	private listener: (state: DraftState) => void = () => {};
	private readonly path: string;
	private state: DraftState;
	private latest: string;
	private saved: string;
	private version: number;
	private timer: number | undefined;
	private queue: Promise<void> = Promise.resolve();
	private paused = false;

	constructor(path: string, content: ConsultationDraft, draft: AttentionForm["draft"]) {
		this.path = path;
		this.latest = this.saved = JSON.stringify(content);
		this.version = draft?.version ?? 0;
		this.state = { status: "saved", savedAt: draft?.updatedAt ?? null, message: null };
	}

	subscribe(listener: (state: DraftState) => void) {
		this.listener = listener;
	}

	get initialState() {
		return this.state;
	}

	get dirty() {
		return this.latest !== this.saved;
	}

	private set(change: Partial<DraftState>) {
		this.state = { ...this.state, ...change };
		this.listener(this.state);
	}

	private schedule() {
		if (this.paused || this.timer !== undefined || this.state.status === "blocked") return;
		this.timer = window.setTimeout(() => {
			this.timer = undefined;
			this.queue = this.queue.then(() => this.save());
		}, DELAY_MS);
	}

	private clear() {
		window.clearTimeout(this.timer);
		this.timer = undefined;
	}

	private body() {
		return { content: JSON.parse(this.latest) as ConsultationDraft, version: this.version, editorId: this.editorId };
	}

	private async save() {
		if (!this.dirty || this.paused) return;
		const sent = this.latest;
		try {
			const result = await apiFetch<{ version: number; updatedAt: number }>(this.path, { method: "PUT", body: this.body() });
			this.version = result.version;
			this.saved = sent;
			this.set({ status: this.dirty ? "pending" : "saved", savedAt: result.updatedAt, message: null });
		} catch (error) {
			if (error instanceof ApiError && error.status >= 400 && error.status < 500) {
				this.set({ status: "blocked", message: error.message });
				return;
			}
			this.set({ status: "offline" });
		}
		if (this.dirty) this.schedule();
	}

	update(content: ConsultationDraft) {
		this.latest = JSON.stringify(content);
		if (!this.dirty) return;
		if (this.state.status === "saved") this.set({ status: "pending" });
		this.schedule();
	}

	/** Detiene el autoguardado y espera el que esté en curso; devuelve la versión vigente. */
	async pause(): Promise<number> {
		this.paused = true;
		this.clear();
		await this.queue;
		return this.version;
	}

	resume() {
		this.paused = false;
		if (this.dirty) this.schedule();
	}

	/** La consulta ya se guardó: no queda nada pendiente. */
	discard() {
		this.paused = true;
		this.saved = this.latest;
	}

	flushOnExit() {
		this.clear();
		if (!this.dirty || this.paused || this.state.status === "blocked") return;
		void apiFetch(this.path, { method: "PUT", body: this.body(), keepalive: true }).catch(() => {});
	}
}

export function useDraftAutosave(appointmentId: string, content: ConsultationDraft, draft: AttentionForm["draft"]) {
	const [saver] = useState(() => new DraftSaver(`/doctor/appointments/${encodeURIComponent(appointmentId)}/draft`, content, draft));
	const [state, setState] = useState(saver.initialState);

	useEffect(() => {
		saver.subscribe(setState);
		const onPageHide = () => saver.flushOnExit();
		const onBeforeUnload = (event: BeforeUnloadEvent) => {
			if (saver.dirty) event.preventDefault();
		};
		window.addEventListener("pagehide", onPageHide);
		window.addEventListener("beforeunload", onBeforeUnload);
		return () => {
			window.removeEventListener("pagehide", onPageHide);
			window.removeEventListener("beforeunload", onBeforeUnload);
			saver.flushOnExit();
		};
	}, [saver]);

	useEffect(() => saver.update(content), [saver, content]);

	return { state, saver };
}
