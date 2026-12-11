// Comprueba un sitio publicado en modo demostración (PROMPTS.md, Fase 3.3).
// Uso en PowerShell: $env:SMOKE_URL="https://…workers.dev"; npm run smoke
import assert from "node:assert/strict";

const base = process.env.SMOKE_URL?.replace(/\/$/, "");
if (!base) {
	console.error("Falta la variable SMOKE_URL con la dirección del sitio.");
	process.exit(1);
}
const api = (path, init) => fetch(`${base}/api/v1${path}`, init);

async function check(name, work) {
	try {
		await work();
		console.log(`OK    ${name}`);
	} catch (error) {
		process.exitCode = 1;
		console.log(`FALLA ${name}: ${error.message}`);
	}
}

await check("la página de inicio de sesión responde", async () => {
	const response = await fetch(`${base}/login`);
	assert.equal(response.status, 200);
	assert.match(await response.text(), /id="root"/);
});

await check("la API responde con su versión", async () => {
	const response = await api("/health");
	assert.equal(response.status, 200);
	const body = await response.json();
	assert.equal(body.status, "ok");
	assert.ok(body.version);
});

const cookies = {};
for (const role of ["student", "doctor", "admin"]) {
	await check(`inicia sesión la cuenta de demostración: ${role}`, async () => {
		const { accounts } = await (await api("/demo/accounts")).json();
		const { email, password } = accounts.find((account) => account.role === role);
		const response = await api("/auth/login", {
			method: "POST",
			headers: { "Content-Type": "application/json", Origin: base },
			body: JSON.stringify({ email, password }),
		});
		assert.equal(response.status, 200);
		cookies[role] = response.headers.getSetCookie()[0].split(";")[0];
	});
}

await check("un estudiante no accede a la administración", async () => {
	assert.ok(cookies.student, "no hay sesión de estudiante");
	const response = await api("/admin/users", { headers: { Cookie: cookies.student } });
	assert.equal(response.status, 403);
});
