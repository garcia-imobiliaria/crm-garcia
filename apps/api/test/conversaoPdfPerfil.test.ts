import { writeFile } from "node:fs/promises";
import path from "node:path";
import { pathToFileURL } from "node:url";

import { expect, test, vi } from "vitest";

import { pdfDeWord } from "../src/services/conversaoPdf";

const chamada = vi.hoisted(() => ({ argumentos: [] as string[] }));
vi.mock("node:child_process", () => ({
	execFile(
		_executavel: string,
		argumentos: string[],
		_opcoes: unknown,
		callback: (erro: Error | null, stdout: string, stderr: string) => void,
	) {
		chamada.argumentos = argumentos;
		const pasta = argumentos[argumentos.indexOf("--outdir") + 1]!;
		void writeFile(path.join(pasta, "contrato.pdf"), "%PDF-1.7").then(
			() => callback(null, "", ""),
			(erro: unknown) => callback(erro instanceof Error ? erro : new Error(String(erro)), "", ""),
		);
	},
}));

test("LibreOffice recebe o perfil como URL de arquivo válida no sistema operacional", async () => {
	await pdfDeWord(Buffer.from("perfil isolado"));
	const args = chamada.argumentos;
	const pasta = args[args.indexOf("--outdir") + 1]!;
	expect(args[0]).toBe(`-env:UserInstallation=${pathToFileURL(path.join(pasta, "perfil")).href}`);
});
