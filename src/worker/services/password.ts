/**
 * Hash de contraseñas con PBKDF2-HMAC-SHA256 (Web Crypto), sal de 16 bytes por usuario y clave de
 * 32 bytes (constitución IV, research R2). 3 000 iteraciones por decisión de los analistas para
 * caber en los 10 ms de CPU del plan gratuito; subir la constante recalcula cada contraseña en el
 * siguiente ingreso correcto (`needsRehash`).
 */
import { base64ToBytes, bytesToBase64, randomBytes, timingSafeEqual } from "../lib/encoding";

export const PBKDF2_ITERATIONS = 3000;
const SALT_BYTES = 16;
const KEY_BITS = 256;

export interface StoredPassword {
	hash: string;
	salt: string;
	iterations: number;
}

async function derive(password: string, salt: Uint8Array, iterations: number): Promise<Uint8Array> {
	const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(password), "PBKDF2", false, [
		"deriveBits",
	]);
	const bits = await crypto.subtle.deriveBits(
		{ name: "PBKDF2", hash: "SHA-256", salt, iterations },
		key,
		KEY_BITS,
	);
	return new Uint8Array(bits);
}

export async function hashPassword(password: string): Promise<StoredPassword> {
	const salt = randomBytes(SALT_BYTES);
	const hash = await derive(password, salt, PBKDF2_ITERATIONS);
	return { hash: bytesToBase64(hash), salt: bytesToBase64(salt), iterations: PBKDF2_ITERATIONS };
}

export async function verifyPassword(password: string, stored: StoredPassword): Promise<boolean> {
	const expected = base64ToBytes(stored.hash);
	const actual = await derive(password, base64ToBytes(stored.salt), stored.iterations);
	return timingSafeEqual(actual, expected);
}

export function needsRehash(stored: { iterations: number }): boolean {
	return stored.iterations !== PBKDF2_ITERATIONS;
}

const DUMMY_SALT = new Uint8Array(SALT_BYTES);

/** Derivación ficticia para que un correo inexistente tarde lo mismo que uno real (research R5). */
export async function hashDummy(password: string): Promise<void> {
	await derive(password, DUMMY_SALT, PBKDF2_ITERATIONS);
}
