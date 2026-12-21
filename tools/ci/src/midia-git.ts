import { execFileSync } from "node:child_process";
import { cpSync, mkdirSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";

import { BRANCH_DE_MIDIA } from "./midia-publicar";

/** Input of {@link publicarNaBranch}. */
export interface OpcoesDePublicacao {
	/** Folder of the code checkout; its `origin` is where the `midia` branch lives. */
	repositorio: string;

	/** Folder on the `midia` branch, like `pr/136`. */
	destino: string;

	/** Folder with the files to publish. */
	pasta: string;

	/** Commit message. */
	mensagem: string;

	/** Extra environment for git, such as the commit author. */
	env?: Record<string, string>;
}

/**
 * Publishes a capture folder to the orphan `midia` branch of `origin`. The work happens in a
 * temporary `git worktree`, so the checkout the person is using keeps its branch, index and files.
 * The destination folder is replaced as a whole; other folders are left as they are. Nothing is
 * committed or pushed when the branch already holds exactly these files.
 *
 * @param opcoes - Checkout, destination, files and message.
 *
 * @returns `true` when a commit was pushed, `false` when there was nothing new.
 */
export function publicarNaBranch(opcoes: OpcoesDePublicacao): boolean {
	const env = { ...process.env, ...opcoes.env };
	const git = (cwd: string, ...args: string[]): string =>
		execFileSync("git", args, { cwd, encoding: "utf8", env, stdio: ["ignore", "pipe", "pipe"] });
	const temporaria = mkdtempSync(join(tmpdir(), "midia-"));
	const trabalho = join(temporaria, "worktree");
	const ramoTemporario = `midia-tmp-${String(process.pid)}`;
	try {
		const existe =
			git(opcoes.repositorio, "ls-remote", "--heads", "origin", BRANCH_DE_MIDIA).trim() !== "";
		if (existe) {
			git(opcoes.repositorio, "fetch", "--quiet", "origin", BRANCH_DE_MIDIA);
			git(opcoes.repositorio, "worktree", "add", "--quiet", "--detach", trabalho, "FETCH_HEAD");
		} else {
			git(opcoes.repositorio, "worktree", "add", "--quiet", "--detach", trabalho, "HEAD");
			git(trabalho, "checkout", "--quiet", "--orphan", ramoTemporario);
			git(trabalho, "rm", "-rf", "--quiet", ".");
		}
		const alvo = join(trabalho, opcoes.destino);
		rmSync(alvo, { recursive: true, force: true });
		mkdirSync(dirname(alvo), { recursive: true });
		cpSync(opcoes.pasta, alvo, { recursive: true });
		git(trabalho, "add", "--all", "--", opcoes.destino);
		if (git(trabalho, "status", "--porcelain").trim() === "") return false;
		git(trabalho, "commit", "--quiet", "-m", opcoes.mensagem);
		git(trabalho, "push", "--quiet", "origin", `HEAD:refs/heads/${BRANCH_DE_MIDIA}`);
		return true;
	} finally {
		try {
			git(opcoes.repositorio, "worktree", "remove", "--force", trabalho);
		} catch {
			// The worktree was never created: nothing to remove.
		}
		try {
			git(opcoes.repositorio, "branch", "-D", ramoTemporario);
		} catch {
			// The temporary branch only exists when the `midia` branch had to be created.
		}
		rmSync(temporaria, { recursive: true, force: true });
	}
}
