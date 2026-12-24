import { readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, test } from "vitest";

import {
	nextVersion,
	novidadesProblems,
	promoteNovidades,
	promoteUnreleased,
	releaseNotes,
	releaseProblems,
} from "../src/release";

const REPOSITORY = "https://github.com/dono/repo";
const changelog = [
	"# Changelog",
	"",
	"## [Unreleased]",
	"",
	"### Added",
	"",
	"- Novo.",
	"",
	"## [0.1.0] - 2026-01-02",
	"",
	"### Fixed",
	"",
	"- Antigo.",
	"",
	`[0.1.0]: ${REPOSITORY}/releases/tag/v0.1.0`,
	"",
].join("\n");

describe("nextVersion", () => {
	test.each([
		["0.0.0", "minor", "0.1.0"],
		["0.1.0", "patch", "0.1.1"],
		["0.1.9", "minor", "0.2.0"],
		["0.9.4", "minor", "0.10.0"],
	])("%s with %s is %s", (current, increment, expected) => {
		expect(nextVersion(current, increment)).toBe(expected);
	});

	test.each(["major", "1.0.0", "premajor", ""])(
		"refuses '%s': the project stays below 1.0.0",
		(increment) => {
			expect(() => nextVersion("0.9.0", increment)).toThrow("patch or minor");
		},
	);

	test.each(["1.0.0", "2.3.4", "0.1", "0.1.0-rc.1"])(
		"refuses the current version '%s'",
		(current) => {
			expect(() => nextVersion(current, "patch")).toThrow(current);
		},
	);
});

describe("promoteUnreleased", () => {
	const promoted = promoteUnreleased(changelog, {
		version: "0.2.0",
		date: "2026-03-04",
		repository: REPOSITORY,
	});

	test("dates the entries and leaves an empty Unreleased above them", () => {
		expect(promoted).toContain(
			"## [Unreleased]\n\n## [0.2.0] - 2026-03-04\n\n### Added\n\n- Novo.\n\n## [0.1.0] - 2026-01-02",
		);
	});

	test("links the version, newest first", () => {
		expect(promoted).toContain(
			`[0.2.0]: ${REPOSITORY}/releases/tag/v0.2.0\n[0.1.0]: ${REPOSITORY}/releases/tag/v0.1.0`,
		);
	});

	test("the first release has no footer yet", () => {
		const first = promoteUnreleased("# Changelog\n\n## [Unreleased]\n\n- Tudo.\n", {
			version: "0.1.0",
			date: "2026-03-04",
			repository: REPOSITORY,
		});
		expect(first.endsWith(`- Tudo.\n\n[0.1.0]: ${REPOSITORY}/releases/tag/v0.1.0\n`)).toBe(true);
	});

	test("refuses a changelog without Unreleased, or with nothing in it", () => {
		const options = { version: "0.2.0", date: "2026-03-04", repository: REPOSITORY };
		expect(() => promoteUnreleased("# Changelog\n", options)).toThrow("Unreleased");
		expect(() => promoteUnreleased("## [Unreleased]\n\n## [0.1.0]\n\n- x\n", options)).toThrow(
			"no entries",
		);
	});
});

const novidades = [
	"# Novidades",
	"",
	"## [Unreleased]",
	"",
	"- Algo novo.",
	"",
	"## [0.1.0] - 2026-01-02",
	"",
	"- Algo antigo.",
	"",
].join("\n");

describe("promoteNovidades", () => {
	test("dates the Unreleased section like the changelog, leaving an empty one above it", () => {
		expect(promoteNovidades(novidades, { version: "0.2.0", date: "2026-03-04" })).toContain(
			"## [Unreleased]\n\n## [0.2.0] - 2026-03-04\n\n- Algo novo.\n\n## [0.1.0] - 2026-01-02",
		);
	});

	test("refuses an empty Unreleased: every version tells users something", () => {
		const vazio = novidades.replace("- Algo novo.\n", "");
		expect(() => promoteNovidades(vazio, { version: "0.2.0", date: "2026-03-04" })).toThrow(
			"no entries",
		);
	});

	test("adds no links: the file has no footer", () => {
		expect(promoteNovidades(novidades, { version: "0.2.0", date: "2026-03-04" })).not.toContain(
			"releases/tag",
		);
	});

	test("refuses a file without Unreleased", () => {
		expect(() =>
			promoteNovidades("# Novidades\n", { version: "0.2.0", date: "2026-03-04" }),
		).toThrow("Unreleased");
	});
});

describe("novidadesProblems", () => {
	test("accepts a dated section with entries", () => {
		expect(novidadesProblems(novidades, "0.1.0")).toEqual([]);
	});

	test("an empty Unreleased is fine between releases", () => {
		expect(novidadesProblems(novidades.replace("- Algo novo.", ""), "0.1.0")).toEqual([]);
	});

	test("reports every released version without entries, not only the current one", () => {
		const antigaVazia = `${novidades}\n## [0.0.9] - 2026-01-01\n`;
		expect(novidadesProblems(antigaVazia, "0.1.0")).toEqual([
			"NOVIDADES.md: 0.0.9 has no entries; write at least one line for users.",
		]);
	});

	test.each([
		["no section", novidades, "0.2.0", "no section"],
		["no date", novidades.replace("## [0.1.0] - 2026-01-02", "## [0.1.0]"), "0.1.0", "date"],
		["no entries", novidades.replace("- Algo antigo.", ""), "0.1.0", "0.1.0 has no entries"],
	])("reports %s", (_case, content, version, message) => {
		expect(novidadesProblems(content, version).join("\n")).toContain(message);
	});
});

describe("NOVIDADES.md groups", () => {
	const agrupado = [
		"# Novidades",
		"",
		"## [Unreleased]",
		"",
		"### Painel",
		"",
		"- Algo novo.",
		"",
		"### Site",
		"",
		"- Algo no site.",
		"",
		"## [0.1.0] - 2026-01-02",
		"",
		"### Site",
		"",
		"- Algo antigo.",
		"",
	].join("\n");
	const semLinhas = agrupado.replace("- Algo novo.", "").replace("- Algo no site.", "");
	const options = { version: "0.2.0", date: "2026-03-04" };

	test("keeps the groups under the dated version and leaves Unreleased empty", () => {
		expect(promoteNovidades(agrupado, options)).toContain(
			"## [Unreleased]\n\n## [0.2.0] - 2026-03-04\n\n### Painel\n\n- Algo novo.\n\n### Site\n\n- Algo no site.\n\n## [0.1.0]",
		);
	});

	test("one empty group, or a missing one, is fine", () => {
		const soSite = agrupado.replace("- Algo novo.", "");
		expect(promoteNovidades(soSite, options)).toContain("- Algo no site.");
		expect(novidadesProblems(agrupado, "0.1.0")).toEqual([]);
	});

	test("refuses to release groups that are all empty", () => {
		expect(() => promoteNovidades(semLinhas, options)).toThrow("no entries");
	});

	test("reports a released version whose groups are all empty", () => {
		expect(novidadesProblems(agrupado.replace("- Algo antigo.", ""), "0.1.0")).toEqual([
			"NOVIDADES.md: 0.1.0 has no entries; write at least one line for users.",
		]);
	});
});

describe("releaseNotes", () => {
	test("is the section of the version, without the heading or the links", () => {
		expect(releaseNotes(changelog, "0.1.0")).toBe("### Fixed\n\n- Antigo.");
		expect(releaseNotes(changelog, "v0.1.0")).toBe("### Fixed\n\n- Antigo.");
	});

	test("is null for a version without a section, and 0.1.0 is not a prefix of 0.1.01", () => {
		expect(releaseNotes(changelog, "0.9.9")).toBeNull();
		expect(releaseNotes(changelog, "0.1")).toBeNull();
	});
});

describe("releaseProblems", () => {
	test("accepts a version with a dated section, entries and a link", () => {
		expect(releaseProblems(changelog, "0.1.0")).toEqual([]);
	});

	test.each([
		["no section", changelog, "0.2.0", "no section"],
		["no date", changelog.replace("## [0.1.0] - 2026-01-02", "## [0.1.0]"), "0.1.0", "date"],
		["no entries", changelog.replace("- Antigo.", ""), "0.1.0", "no entries"],
		["no link", changelog.replace(/^\[0\.1\.0\]:.*$/m, ""), "0.1.0", "link"],
		["1.0.0 or later", changelog.replaceAll("0.1.0", "1.0.0"), "1.0.0", "below 1.0.0"],
	])("reports %s", (_case, content, version, message) => {
		expect(releaseProblems(content, version).join("\n")).toContain(message);
	});
});

describe("this repository", () => {
	const root = join(import.meta.dirname, "../../..");
	const manifest = JSON.parse(readFileSync(join(root, "package.json"), "utf8")) as {
		version: string;
	};

	test("the changelog is ready for the version in package.json", () => {
		expect(
			releaseProblems(readFileSync(join(root, "CHANGELOG.md"), "utf8"), manifest.version),
		).toEqual([]);
	});

	test("NOVIDADES.md has a dated section for the version in package.json, and no empty version", () => {
		expect(
			novidadesProblems(readFileSync(join(root, "NOVIDADES.md"), "utf8"), manifest.version),
		).toEqual([]);
	});

	test("every line of NOVIDADES.md sits under ### Painel or ### Site", () => {
		const soltas: string[] = [];
		let grupo: string | null = null;
		for (const line of readFileSync(join(root, "NOVIDADES.md"), "utf8").split("\n")) {
			if (line.startsWith("## ")) grupo = null;
			else if (line.startsWith("### ")) grupo = line.slice(4).trim();
			else if (line.startsWith("- ") && grupo !== "Painel" && grupo !== "Site") soltas.push(line);
		}
		expect(soltas).toEqual([]);
	});

	test("only the root has a version: workspaces are private and released together", () => {
		const { workspaces } = JSON.parse(readFileSync(join(root, "package.json"), "utf8")) as {
			workspaces: string[];
		};
		const files = workspaces.flatMap((pattern) => [
			...new Bun.Glob(`${pattern}/package.json`).scanSync({ cwd: root }),
		]);
		expect(files.length).toBeGreaterThan(5);
		for (const file of files)
			expect(JSON.parse(readFileSync(join(root, file), "utf8")), file).not.toHaveProperty(
				"version",
			);
	});
});
