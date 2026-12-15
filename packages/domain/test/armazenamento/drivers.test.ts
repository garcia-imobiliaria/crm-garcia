import { createHash, randomUUID } from "node:crypto";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";

import { S3Client } from "bun";
import { afterAll, describe, expect, test } from "vitest";

import { driverDisco, driverS3 } from "../../src/armazenamento/drivers";

import type { Driver } from "../../src/armazenamento/drivers";

const pasta = await mkdtemp(path.join(tmpdir(), "crm-armazenamento-"));
afterAll(() => rm(pasta, { recursive: true, force: true }));

/**
 * Lê um fluxo inteiro.
 *
 * @param corpo - Fluxo devolvido pelo driver.
 *
 * @returns Os bytes lidos.
 */
async function bytesDe(corpo: ReadableStream<Uint8Array>) {
	return new Uint8Array(await new Response(corpo).arrayBuffer());
}

const hash = (bytes: Uint8Array) => createHash("sha256").update(bytes).digest("hex");

// O mesmo conjunto roda no disco e no S3. O S3 precisa de `S3_ENDPOINT` (o SeaweedFS do
// `bun run db:up` ou o serviço da CI); sem ele, o conjunto aparece como ignorado.
const drivers: [string, (() => Driver) | undefined][] = [
	["disco", () => driverDisco(pasta)],
	[
		"s3",
		process.env.S3_ENDPOINT ?
			() => driverS3(new S3Client({ bucket: process.env.S3_BUCKET ?? "crm" }))
		:	undefined,
	],
];

for (const [nome, criar] of drivers)
	describe.skipIf(!criar)(`driver ${nome}`, () => {
		const driver = () => {
			if (!criar) throw new Error("Driver indisponível.");
			return criar();
		};
		const chave = () => `teste/${randomUUID()}`;

		test("grava, lê em fluxo e apaga, sem alterar os bytes", async () => {
			const conteudo = new Uint8Array(3 * 1024 * 1024).map((_, posicao) => posicao % 251);
			const alvo = chave();
			await driver().gravar(alvo, conteudo, "image/jpeg");
			const lido = await driver().ler(alvo);
			expect(lido).toBeDefined();
			if (!lido) return;
			expect(hash(await bytesDe(lido))).toBe(hash(conteudo));
			await driver().apagar(alvo);
			expect(await driver().ler(alvo)).toBeUndefined();
		});

		test("chave inexistente: leitura vazia e exclusão sem erro", async () => {
			const alvo = chave();
			expect(await driver().ler(alvo)).toBeUndefined();
			await expect(driver().apagar(alvo)).resolves.toBeUndefined();
		});

		test("recusa chaves fora do padrão", async () => {
			for (const invalida of ["../fora", "/absoluta", "a//b", "a/../b", "ESPAÇO x", ""])
				await expect(driver().gravar(invalida, new Uint8Array([1]), "image/png")).rejects.toThrow(
					"Chave",
				);
		});
	});
