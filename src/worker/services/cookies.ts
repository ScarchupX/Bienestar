/** Cookie de sesión `__Host-` (constitución IV, research R3). */
export const SESSION_COOKIE = "__Host-bienestar_session";

export function sessionCookie(token: string): string {
	return `${SESSION_COOKIE}=${token}; HttpOnly; Secure; SameSite=Lax; Path=/`;
}

export function clearSessionCookie(): string {
	return `${SESSION_COOKIE}=; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=0`;
}

/** Lee el token de la cabecera Cookie. */
export function readSessionToken(cookieHeader: string | undefined | null): string | null {
	if (!cookieHeader) return null;
	for (const part of cookieHeader.split(";")) {
		const [name, ...rest] = part.trim().split("=");
		if (name === SESSION_COOKIE) {
			const value = rest.join("=");
			return value.length > 0 ? value : null;
		}
	}
	return null;
}
