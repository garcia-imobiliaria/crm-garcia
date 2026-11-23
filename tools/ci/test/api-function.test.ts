import {
	copyFileSync,
	lstatSync,
	mkdirSync,
	mkdtempSync,
	readdirSync,
	readFileSync,
	readlinkSync,
	rmSync,
	symlinkSync,
	writeFileSync,
} from "node:fs";
import { readFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";

import { nodeFileTrace } from "@vercel/nft";
import { afterAll, beforeAll, describe, expect, test } from "vitest";

const root = join(import.meta.dirname, "../../..");
const transpiler = new Bun.Transpiler({ loader: "ts", target: "bun" });
const TEMPLATES = "packages/domain/modelos";

/** Starts the API from its entry on a free port, prints the answer of `/health` and exits. */
const PROBE = `
const { default: app } = await import(process.cwd() + "/apps/api/src/app.js");
const server = app.listen(0, async () => {
	const resposta = await fetch("http://localhost:" + server.address().port + "/health");
	console.log(resposta.status, await resposta.text());
	process.exit(0);
});
`;

/**
 * Tells whether a file is TypeScript that Vercel compiles.
 *
 * @param file - Path of the file.
 *
 * @returns `true` for `.ts` sources, `false` for declarations and everything else.
 */
function isSource(file: string): boolean {
	return file.endsWith(".ts") && !file.endsWith(".d.ts");
}

/**
 * Files Vercel ships in the API's function: what its tracer reaches from the entry, with the
 * options of its Express builder for Bun.
 *
 * @returns Paths relative to the repository root.
 */
async function shippedFiles(): Promise<string[]> {
	const { fileList } = await nodeFileTrace([join(root, "apps/api/src/app.ts")], {
		base: root,
		processCwd: join(root, "apps/api"),
		ts: true,
		mixedModules: true,
		conditions: ["bun"],
		readFile: async (file) => {
			if (!lstatSync(file, { throwIfNoEntry: false })?.isFile()) return null;
			const source = await readFile(file);
			return isSource(file) ? transpiler.transformSync(source.toString()) : source;
		},
	});
	return [...fileList];
}

/**
 * Lays out the function's folder: links stay links, and `.ts` becomes `.js`.
 *
 * @param files - Paths relative to the repository root.
 * @param folder - Destination.
 */
function layOut(files: string[], folder: string) {
	for (const file of files) {
		const source = join(root, file);
		const target = join(folder, file);
		mkdirSync(dirname(target), { recursive: true });
		if (lstatSync(source).isSymbolicLink()) symlinkSync(readlinkSync(source), target);
		else if (isSource(file))
			writeFileSync(
				target.replace(/\.ts$/, ".js"),
				transpiler.transformSync(readFileSync(source, "utf8")),
			);
		else copyFileSync(source, target);
	}
}

// Vercel compiles the workspace packages to .js and ships no .ts. A package entry the tracer cannot
// follow, or that names a `.ts` file, breaks every request with "Cannot find module".
describe("the API's function on Vercel", () => {
	const folder = mkdtempSync(join(tmpdir(), "api-function-"));
	let files: string[] = [];

	beforeAll(async () => {
		files = await shippedFiles();
		layOut(files, folder);
	}, 60_000);

	afterAll(() => {
		rmSync(folder, { recursive: true, force: true });
	});

	test("starts and answers /health with only the files it ships", async () => {
		const probe = Bun.spawn([process.execPath, "-e", PROBE], {
			cwd: folder,
			env: {
				PATH: process.env.PATH,
				DATABASE_URL: "postgres://user@localhost/none",
				JWT_SECRET: "a".repeat(48),
			},
			stdout: "pipe",
			stderr: "pipe",
		});
		const [output, errors] = await Promise.all([
			new Response(probe.stdout).text(),
			new Response(probe.stderr).text(),
		]);
		expect(errors).toBe("");
		expect(output.trim()).toBe('200 {"status":"ok"}');
	}, 30_000);

	test("ships every contract and inspection template", () => {
		const templates = readdirSync(join(root, TEMPLATES), { recursive: true, withFileTypes: true })
			.filter((entry) => entry.isFile())
			.map((entry) => join(entry.parentPath, entry.name).slice(root.length + 1));
		expect(templates.length).toBeGreaterThan(0);
		expect(files.filter((file) => file.startsWith(TEMPLATES)).sort()).toEqual(templates.sort());
	});
});
