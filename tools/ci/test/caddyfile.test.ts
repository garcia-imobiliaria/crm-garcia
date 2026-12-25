import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { join } from "node:path";

import { afterAll, beforeAll, describe, expect, test } from "vitest";

// Runs deploy/Caddyfile in the Caddy image that production uses, in front of a stub `web` that
// answers with the path it received, so each test sees where Caddy sent the request.

const caddyfile = join(import.meta.dirname, "../../../deploy/Caddyfile");
// Same image as deploy/compose.yml, from the mirror CI uses because Docker Hub refuses runners (F-18).
const imagem = "mirror.gcr.io/library/caddy:2.10";
const sufixo = [process.pid, Date.now()].join("-");
const rede = `crm-caddy-teste-${sufixo}`;
const stub = `crm-caddy-web-${sufixo}`;
const proxy = `crm-caddy-proxy-${sufixo}`;
const crm = "crm.localhost";
const site = "site.localhost";
let porta = "";

/**
 * Runs docker with the given arguments and fails the test run when it fails.
 *
 * @param argumentos - Arguments after `docker`.
 *
 * @returns Its standard output, trimmed.
 */
function docker(...argumentos: string[]): string {
	const resultado = spawnSync("docker", argumentos, { encoding: "utf8" });
	if (resultado.status !== 0)
		throw new Error(`docker ${argumentos.join(" ")}: ${resultado.stderr}`);
	return resultado.stdout.trim();
}

/**
 * What a container was doing, for the message of a failed start. Caddy logs to stderr.
 *
 * @param nome - Container name.
 *
 * @returns Its state and last log lines.
 */
function estado(nome: string): string {
	const registros = spawnSync("docker", ["logs", "--tail", "30", nome], { encoding: "utf8" });
	return [
		`${nome}: ${docker("inspect", "--format", "{{json .State}}", nome)}`,
		registros.stdout,
		registros.stderr,
	].join("\n");
}

/**
 * Requests a URL through the Caddy under test, without following redirects.
 *
 * @param host - Host name the request is for.
 * @param caminho - Path and query.
 *
 * @returns Status, `Location` header and body.
 */
function pedir(host: string, caminho: string) {
	const resultado = spawnSync(
		"curl",
		[
			"-sk",
			"--resolve",
			`${host}:${porta}:127.0.0.1`,
			"-o",
			"-",
			"-w",
			"\n%{http_code} %{redirect_url}",
			`https://${host}:${porta}${caminho}`,
		],
		{ encoding: "utf8" },
	);
	const linhas = resultado.stdout.split("\n");
	const [status = "", destino = ""] = (linhas.pop() ?? "").split(" ");
	return { status: Number(status), destino, corpo: linhas.join("\n") };
}

beforeAll(() => {
	docker("network", "create", rede);
	docker(
		"run",
		"-d",
		"--name",
		stub,
		"--network",
		rede,
		"--network-alias",
		"web",
		imagem,
		"caddy",
		"respond",
		"--listen",
		":3000",
		"--body",
		"web {http.request.uri}",
	);
	docker(
		"run",
		"-d",
		"--name",
		proxy,
		"--network",
		rede,
		"-p",
		"127.0.0.1::443",
		"-e",
		`CRM_DOMINIO=${crm}`,
		"-e",
		`SITE_DOMINIO=${site}`,
		"-e",
		"ACME_EMAIL=teste@example.com",
		"-v",
		`${caddyfile}:/etc/caddy/Caddyfile:ro`,
		imagem,
	);
	porta = docker("port", proxy, "443/tcp").split(":").pop() ?? "";
	// A busy CI runner can take tens of seconds; the hook's own limit is longer.
	const limite = Date.now() + 80_000;
	while (Date.now() < limite) {
		if (pedir(crm, "/login").status === 200) return;
		spawnSync("sleep", ["0.2"]);
	}
	throw new Error(`Caddy did not start.\n${estado(proxy)}\n${estado(stub)}`);
}, 120_000);

afterAll(() => {
	spawnSync("docker", ["rm", "-f", proxy, stub]);
	spawnSync("docker", ["network", "rm", rede]);
});

test("runs the Caddy version that production runs", () => {
	const compose = readFileSync(join(import.meta.dirname, "../../../deploy/compose.yml"), "utf8");
	const versao = imagem.split(":").pop() ?? "";
	expect(compose).toContain(`image: caddy:${versao}\n`);
});

describe("CRM domain", () => {
	test("serves the panel", () => {
		expect(pedir(crm, "/login").corpo).toBe("web /login");
		expect(pedir(crm, "/robots.txt").corpo).toBe("web /robots.txt");
	});

	test("sends the public site to its own domain", () => {
		expect(pedir(crm, "/site")).toMatchObject({ status: 301, destino: `https://${site}/` });
		expect(pedir(crm, "/site/imovel/abc?foto=2")).toMatchObject({
			status: 301,
			destino: `https://${site}/site/imovel/abc?foto=2`,
		});
	});
});

describe("site domain", () => {
	test("serves the showcase at the root and under /site", () => {
		expect(pedir(site, "/").corpo).toBe("web /site");
		expect(pedir(site, "/site/quem-somos").corpo).toBe("web /site/quem-somos");
		expect(pedir(site, "/_next/static/app.js").corpo).toBe("web /_next/static/app.js");
		expect(pedir(site, "/garcia-logo.png").corpo).toBe("web /garcia-logo.png");
	});

	test("serves its own robots.txt and sitemap.xml", () => {
		expect(pedir(site, "/robots.txt").corpo).toBe("web /site/robots.txt");
		expect(pedir(site, "/sitemap.xml").corpo).toBe("web /site/sitemap.xml");
	});

	test("never sends visitors to the CRM: other paths go to the site, which shows its 404", () => {
		for (const caminho of ["/login", "/imoveis/123", "/api/imoveis"]) {
			const resposta = pedir(site, caminho);
			expect(resposta.status, caminho).toBe(200);
			expect(resposta.corpo, caminho).toBe(`web /site${caminho}`);
		}
	});

	test("www redirects to the bare domain", () => {
		expect(pedir(`www.${site}`, "/site/quem-somos")).toMatchObject({
			status: 301,
			destino: `https://${site}/site/quem-somos`,
		});
	});
});
