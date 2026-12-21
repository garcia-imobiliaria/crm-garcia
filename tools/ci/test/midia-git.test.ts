import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { afterEach, beforeEach, describe, expect, test } from "vitest";

import { publicarNaBranch } from "../src/midia-git";

const identidade = {
	GIT_AUTHOR_NAME: "Teste",
	GIT_AUTHOR_EMAIL: "teste@example.com",
	GIT_COMMITTER_NAME: "Teste",
	GIT_COMMITTER_EMAIL: "teste@example.com",
};

/**
 * Runs git in a folder.
 *
 * @param cwd - Folder (or bare repository) to run in.
 * @param args - Arguments after `git`.
 *
 * @returns Standard output.
 */
function git(cwd: string, ...args: string[]): string {
	return execFileSync("git", args, {
		cwd,
		encoding: "utf8",
		env: { ...process.env, ...identidade },
	});
}

describe("publicarNaBranch", () => {
	let raiz = "";
	let remoto = "";
	let trabalho = "";
	let saida = "";

	beforeEach(() => {
		raiz = mkdtempSync(join(tmpdir(), "midia-git-"));
		remoto = join(raiz, "remoto.git");
		trabalho = join(raiz, "trabalho");
		saida = join(raiz, "saida");
		git(raiz, "init", "--bare", "-q", "-b", "main", remoto);
		mkdirSync(trabalho);
		git(trabalho, "init", "-q", "-b", "dev");
		git(trabalho, "remote", "add", "origin", remoto);
		writeFileSync(join(trabalho, "codigo.txt"), "código\n");
		git(trabalho, "add", ".");
		git(trabalho, "commit", "-q", "-m", "init");
		mkdirSync(saida);
		writeFileSync(join(saida, "a-1280.png"), "png-1");
	});

	afterEach(() => {
		rmSync(raiz, { recursive: true, force: true });
	});

	/**
	 * Lists the files on the remote `midia` branch.
	 *
	 * @returns File paths, sorted.
	 */
	function arquivosNoRemoto(): string[] {
		return git(remoto, "ls-tree", "-r", "--name-only", "midia").split("\n").filter(Boolean).sort();
	}

	test("creates the orphan midia branch with the files under the destination and leaves the checkout alone", () => {
		const antes = git(trabalho, "status", "--porcelain=v1", "--branch");
		publicarNaBranch({
			repositorio: trabalho,
			destino: "pr/136",
			pasta: saida,
			mensagem: "media: pr 136",
			env: identidade,
		});
		expect(arquivosNoRemoto()).toEqual(["pr/136/a-1280.png"]);
		expect(git(remoto, "rev-list", "--max-parents=0", "midia").trim().split("\n")).toHaveLength(1);
		expect(git(remoto, "log", "-1", "--format=%s", "midia").trim()).toBe("media: pr 136");
		// The code branch is untouched: same status, no extra worktree, no leftover local branch.
		expect(git(trabalho, "status", "--porcelain=v1", "--branch")).toBe(antes);
		expect(git(trabalho, "worktree", "list", "--porcelain").match(/^worktree /gm)).toHaveLength(1);
		expect(git(trabalho, "branch", "--list").trim()).toBe("* dev");
		expect(git(remoto, "branch", "--list", "--format=%(refname:short)").trim()).toBe("midia");
	});

	test("adds to the existing branch, replacing only its own destination", () => {
		publicarNaBranch({
			repositorio: trabalho,
			destino: "pr/136",
			pasta: saida,
			mensagem: "media: pr 136",
			env: identidade,
		});
		writeFileSync(join(saida, "a-1280.png"), "png-2");
		writeFileSync(join(saida, "b-1280.gif"), "gif");
		publicarNaBranch({
			repositorio: trabalho,
			destino: "fluxos/novidades",
			pasta: saida,
			mensagem: "media: fluxo novidades",
			env: identidade,
		});
		publicarNaBranch({
			repositorio: trabalho,
			destino: "pr/136",
			pasta: saida,
			mensagem: "media: pr 136 again",
			env: identidade,
		});
		expect(arquivosNoRemoto()).toEqual([
			"fluxos/novidades/a-1280.png",
			"fluxos/novidades/b-1280.gif",
			"pr/136/a-1280.png",
			"pr/136/b-1280.gif",
		]);
		expect(git(remoto, "show", "midia:pr/136/a-1280.png")).toBe("png-2");
	});

	test("does not commit again when nothing changed", () => {
		const opcoes = {
			repositorio: trabalho,
			destino: "pr/136",
			pasta: saida,
			mensagem: "media: pr 136",
			env: identidade,
		};
		publicarNaBranch(opcoes);
		publicarNaBranch(opcoes);
		expect(git(remoto, "rev-list", "--count", "midia").trim()).toBe("1");
	});

	test("removes a file that the new capture no longer has", () => {
		writeFileSync(join(saida, "velho-1280.png"), "velho");
		const opcoes = {
			repositorio: trabalho,
			destino: "pr/7",
			pasta: saida,
			mensagem: "media: pr 7",
			env: identidade,
		};
		publicarNaBranch(opcoes);
		rmSync(join(saida, "velho-1280.png"));
		publicarNaBranch(opcoes);
		expect(arquivosNoRemoto()).toEqual(["pr/7/a-1280.png"]);
	});
});
