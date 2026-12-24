/** What {@link onlyReleaseNotes} needs to judge a pull request. */
export interface ReleaseDiffInput {
	/** Every path the pull request adds, changes, removes or renames. */
	files: string[];

	/** `git diff -U0` of the root `package.json`. */
	packageDiff: string;
}

/** The files `bun run release:prepare` writes. */
const RELEASE_FILES = new Set(["CHANGELOG.md", "NOVIDADES.md", "package.json"]);

/** The root version: one tab deep, as the formatter keeps it. */
const VERSION_LINE = /^[-+]\t"version": "\d+\.\d+\.\d+",$/;

/**
 * Whether a pull request only prepares a release: the version line of the root `package.json` and
 * the two notes. Such a change cannot break a page or a route, and the `dev` to `main` pull request
 * runs every test again on the same code.
 *
 * @param input - The pull request.
 * @param input.files - Every path it changes.
 * @param input.packageDiff - `git diff -U0` of the root `package.json`.
 *
 * @returns False when anything else changed or the diff is not the expected one.
 */
export function onlyReleaseNotes({ files, packageDiff }: ReleaseDiffInput): boolean {
	if (!files.includes("package.json") || !files.every((file) => RELEASE_FILES.has(file)))
		return false;
	const [, ...hunks] = packageDiff.split(/^@@ .*$/m);
	const changed = hunks.flatMap((hunk) => hunk.split("\n")).filter(Boolean);
	return changed.length === 2 && changed.every((line) => VERSION_LINE.test(line));
}
