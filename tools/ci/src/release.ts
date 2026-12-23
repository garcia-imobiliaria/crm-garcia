/** Version the changelog functions work with: three numbers, no pre-release. */
const VERSION = /^(\d+)\.(\d+)\.(\d+)$/;
const FOOTER_LINK = /^\[[^\]]+\]:/;
const BULLET = /^\s*-\s/m;

/** What a promoted section needs besides its entries. */
export interface PromoteOptions {
	/** Version being released, such as `0.2.0`. */
	version: string;

	/** Release date as `YYYY-MM-DD`. */
	date: string;

	/** Repository address, for the link to the release. */
	repository: string;
}

/**
 * Next version of the project. There is no major increment: 1.0.0 is a decision to make in
 * `docs/plan/decisions/releases.md`, not a command.
 *
 * @param current - Version in `package.json`.
 * @param increment - `patch` or `minor`.
 *
 * @returns The next version, below 1.0.0.
 *
 * @throws {Error} When the increment or the current version is not allowed.
 */
export function nextVersion(current: string, increment: string): string {
	const [, major, minor, patch] = VERSION.exec(current) ?? [];
	if (major !== "0")
		throw new Error(`Invalid current version "${current}": expected 0.x.y, below 1.0.0.`);
	if (increment === "minor") return `0.${String(Number(minor) + 1)}.0`;
	if (increment === "patch") return `0.${String(minor)}.${String(Number(patch) + 1)}`;
	throw new Error(`Invalid increment "${increment}": use patch or minor.`);
}

/**
 * Lines of a changelog section, without its heading.
 *
 * @param changelog - Content of `CHANGELOG.md`.
 * @param name - `Unreleased` or a version.
 *
 * @returns The trimmed section, or null when there is no such heading.
 */
function section(changelog: string, name: string): string | null {
	const lines = changelog.split("\n");
	const start = lines.findIndex((line) => line.startsWith(`## [${name}]`));
	if (start === -1) return null;
	const rest = lines.slice(start + 1);
	const end = rest.findIndex((line) => line.startsWith("## [") || FOOTER_LINK.test(line));
	return (end === -1 ? rest : rest.slice(0, end)).join("\n").trim();
}

/**
 * Turns the entries under `## [Unreleased]` into a dated section with a link, leaving an empty
 * `## [Unreleased]` above it.
 *
 * @param changelog - Content of `CHANGELOG.md`.
 * @param options - Version, date and repository.
 *
 * @returns The new content.
 *
 * @throws {Error} When there is no Unreleased section, or it has no entries.
 */
export function promoteUnreleased(changelog: string, options: PromoteOptions): string {
	const { version, date, repository } = options;
	const entries = section(changelog, "Unreleased");
	if (entries === null) throw new Error("CHANGELOG.md has no ## [Unreleased] section.");
	if (!BULLET.test(entries)) throw new Error("## [Unreleased] has no entries to release.");
	const link = `[${version}]: ${repository}/releases/tag/v${version}`;
	const lines = changelog
		.replace(/^## \[Unreleased\].*$/m, `## [Unreleased]\n\n## [${version}] - ${date}`)
		.trimEnd()
		.split("\n");
	const footer = lines.findIndex((line) => FOOTER_LINK.test(line));
	const promoted = footer === -1 ? [...lines, "", link] : lines.toSpliced(footer, 0, link);
	return `${promoted.join("\n")}\n`;
}

/**
 * Dates the `## [Unreleased]` section of `NOVIDADES.md`, leaving an empty one above it. Like the
 * changelog, it needs entries: a release with nothing visible still says so in users' terms
 * (`docs/plan/decisions/releases.md`). Unlike the changelog, there are no links.
 *
 * @param novidades - Content of `NOVIDADES.md`.
 * @param options - Version and date.
 *
 * @returns The new content.
 *
 * @throws {Error} When there is no Unreleased section, or it has no entries.
 */
export function promoteNovidades(
	novidades: string,
	options: Pick<PromoteOptions, "version" | "date">,
): string {
	const entries = section(novidades, "Unreleased");
	if (entries === null) throw new Error("NOVIDADES.md has no ## [Unreleased] section.");
	if (!BULLET.test(entries))
		throw new Error(
			"## [Unreleased] in NOVIDADES.md has no entries; write at least one line for users.",
		);
	return novidades
		.replace(
			/^## \[Unreleased\].*$/m,
			`## [Unreleased]\n\n## [${options.version}] - ${options.date}`,
		)
		.replaceAll(/\n{3,}/g, "\n\n");
}

/**
 * What keeps `NOVIDADES.md` from being ready for a version: a dated section for it, and entries in
 * every released version (only `Unreleased` may be empty, between releases).
 *
 * @param novidades - Content of `NOVIDADES.md`.
 * @param version - Version in `package.json`.
 *
 * @returns One message per problem; empty when the file is ready.
 */
export function novidadesProblems(novidades: string, version: string): string[] {
	if (section(novidades, version) === null) return [`NOVIDADES.md has no section for ${version}.`];
	const released = novidades
		.split("\n")
		.map((line) => /^## \[([^\]]+)\] - \d{4}-\d{2}-\d{2}$/.exec(line)?.[1])
		.filter((name) => name !== undefined);
	const empty = released
		.filter((name) => !BULLET.test(section(novidades, name) ?? ""))
		.map((name) => `NOVIDADES.md: ${name} has no entries; write at least one line for users.`);
	return released.includes(version) ? empty : (
			[`The heading of ${version} in NOVIDADES.md has no date.`, ...empty]
		);
}

/**
 * Notes of a release: its changelog section.
 *
 * @param changelog - Content of `CHANGELOG.md`.
 * @param version - Version or tag, such as `0.2.0` or `v0.2.0`.
 *
 * @returns The section, or null when the version has none.
 */
export function releaseNotes(changelog: string, version: string): string | null {
	return section(changelog, version.replace(/^v/, ""));
}

/**
 * What keeps a version from being released.
 *
 * @param changelog - Content of `CHANGELOG.md`.
 * @param version - Version in `package.json`.
 *
 * @returns One message per problem; empty when the version is ready.
 */
export function releaseProblems(changelog: string, version: string): string[] {
	const lines = changelog.split("\n");
	const notes = releaseNotes(changelog, version);
	const dated = lines.some((line) => {
		const [, name] = /^## \[([^\]]+)\] - \d{4}-\d{2}-\d{2}$/.exec(line) ?? [];
		return name === version;
	});
	const problems: string[] = [];
	if (VERSION.exec(version)?.[1] !== "0") problems.push(`${version} is not below 1.0.0.`);
	if (notes === null) problems.push(`CHANGELOG.md has no section for ${version}.`);
	else if (!BULLET.test(notes)) problems.push(`The section of ${version} has no entries.`);
	if (notes !== null && !dated) problems.push(`The heading of ${version} has no date.`);
	if (!lines.some((line) => line.startsWith(`[${version}]:`)))
		problems.push(`CHANGELOG.md has no link for ${version}.`);
	return problems;
}
