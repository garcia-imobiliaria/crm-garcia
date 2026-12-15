import { spawnSync } from "node:child_process";
import { join } from "node:path";

import { describe, expect, test } from "vitest";

const biblioteca = join(import.meta.dirname, "../../../deploy/backup-lib.sh");

/**
 * Runs one function of `deploy/backup-lib.sh` in bash with `nomes` on stdin.
 *
 * @param funcao - Function name and arguments, already quoted for the shell.
 * @param nomes - Lines given on stdin.
 *
 * @returns Exit status and the non-empty stdout lines.
 */
function rodar(funcao: string, nomes: string[]) {
	const resultado = spawnSync(
		"bash",
		["-c", `set -euo pipefail; source "$0"; ${funcao}`, biblioteca],
		{
			input: nomes.map((nome) => `${nome}\n`).join(""),
			encoding: "utf8",
		},
	);
	return {
		status: resultado.status,
		linhas: resultado.stdout.split("\n").filter((linha) => linha !== ""),
	};
}

/** Backup names for consecutive days of October 2026 at 03:00. */
const dias = (de: number, ate: number) =>
	Array.from(
		{ length: ate - de + 1 },
		(_, deslocamento) => `2026-10-${String(de + deslocamento).padStart(2, "0")}_030000`,
	);

describe("backups_a_apagar", () => {
	test("keeps the newest N and lists the older ones, oldest first", () => {
		const nomes = dias(1, 16).reverse();
		expect(rodar("backups_a_apagar 14", nomes)).toEqual({
			status: 0,
			linhas: ["2026-10-01_030000", "2026-10-02_030000"],
		});
	});

	test("lists nothing while there are N or fewer", () => {
		expect(rodar("backups_a_apagar 14", dias(1, 14)).linhas).toEqual([]);
		expect(rodar("backups_a_apagar 14", []).linhas).toEqual([]);
	});

	test("accepts directory listings with a trailing slash and returns bare names", () => {
		expect(
			rodar("backups_a_apagar 2", [
				"2026-10-03_030000/",
				"2026-10-01_030000/",
				"2026-10-02_030000/",
			]).linhas,
		).toEqual(["2026-10-01_030000"]);
	});

	test("never lists names that are not complete backups", () => {
		const nomes = [
			...dias(1, 3),
			"2026-10-04_030000.parcial",
			"notas.txt",
			"crm-backup.log",
			"2026-10-0_030000",
		];
		expect(rodar("backups_a_apagar 1", nomes).linhas).toEqual([
			"2026-10-01_030000",
			"2026-10-02_030000",
		]);
	});

	test("refuses a retention below one", () => {
		expect(rodar("backups_a_apagar 0", dias(1, 3)).status).not.toBe(0);
		expect(rodar("backups_a_apagar abc", dias(1, 3)).status).not.toBe(0);
	});
});

describe("backup_escolher", () => {
	const nomes = [
		"2026-10-12_030000/",
		"2026-10-13_030000/",
		"2026-10-13_150000/",
		"2026-10-13_160000.parcial",
	];

	test("picks the newest complete backup of a date", () => {
		expect(rodar("backup_escolher 2026-10-13", nomes)).toEqual({
			status: 0,
			linhas: ["2026-10-13_150000"],
		});
	});

	test("picks an exact backup name", () => {
		expect(rodar("backup_escolher 2026-10-13_030000", nomes).linhas).toEqual(["2026-10-13_030000"]);
	});

	test("picks the newest backup for 'ultimo'", () => {
		expect(rodar("backup_escolher ultimo", nomes).linhas).toEqual(["2026-10-13_150000"]);
	});

	test("fails when nothing matches", () => {
		expect(rodar("backup_escolher 2026-10-01", nomes)).toEqual({ status: 1, linhas: [] });
		expect(rodar("backup_escolher 2026-10-13_16", nomes).status).toBe(1);
	});
});

describe("opcoes_compose", () => {
	test("turns the project and the ':'-separated file lists into docker compose options", () => {
		expect(
			rodar(
				"opcoes_compose crm-local a/compose.yml:b/build.yml /etc/producao.env:/etc/versao.env",
				[],
			).linhas,
		).toEqual([
			"-p",
			"crm-local",
			"-f",
			"a/compose.yml",
			"-f",
			"b/build.yml",
			"--env-file",
			"/etc/producao.env",
			"--env-file",
			"/etc/versao.env",
		]);
	});

	test("leaves out the project when it is empty and keeps a single env file", () => {
		expect(rodar("opcoes_compose '' compose.yml /etc/producao.env", []).linhas).toEqual([
			"-f",
			"compose.yml",
			"--env-file",
			"/etc/producao.env",
		]);
	});

	test("keeps spaces inside a path", () => {
		expect(rodar("opcoes_compose '' 'pasta com espaço/compose.yml' ''", []).linhas).toEqual([
			"-f",
			"pasta com espaço/compose.yml",
		]);
	});
});
