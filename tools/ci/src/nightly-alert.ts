/** Title of the one issue that tracks failing nights. */
export const ALERT_TITLE = "Nightly checks are failing";

/** Author of the issues a workflow opens with its own token. */
const WORKFLOW_AUTHOR = "app/github-actions";

/** Conclusions that need no attention; a job still running has an empty one. */
const FINE = new Set(["success", "skipped", "neutral", ""]);

/** A job of the run, as `gh run view --json jobs` lists it. */
export interface NightlyJob {
	name: string;
	conclusion: string;
}

/** An open issue, as `gh issue list --json number,title,author` lists it. */
export interface OpenIssue {
	number: number;
	title: string;
	author: { login: string };
}

/** What to do with the tracking issue after a night. */
export type AlertAction =
	| { kind: "none" }
	| { kind: "open"; title: string; body: string }
	| { kind: "comment" | "close"; issue: number; body: string };

/**
 * Finds the tracking issue. The repository is public, so an issue with the same title opened by
 * a person is not it.
 *
 * @param issues - Open issues.
 *
 * @returns Its number, or `undefined` when none is open.
 */
export function openAlert(issues: OpenIssue[]): number | undefined {
	return issues.find(
		({ title, author }) => title === ALERT_TITLE && author.login === WORKFLOW_AUTHOR,
	)?.number;
}

/**
 * Decides what to do after a night: one issue stays open while nights fail, with a comment for
 * each new failure, and closes after a clean one. Only job names go in the text, never logs.
 *
 * @param jobs - Jobs of the run.
 * @param issue - Number of the open tracking issue, if any.
 * @param run - Address of the run.
 *
 * @returns The action to take.
 */
export function nightlyAlert(
	jobs: NightlyJob[],
	issue: number | undefined,
	run: string,
): AlertAction {
	const failed = jobs.filter(({ conclusion }) => !FINE.has(conclusion));
	if (failed.length === 0)
		return issue === undefined ?
				{ kind: "none" }
			:	{ kind: "close", issue, body: `Last night passed: ${run}` };
	const list = failed.map(({ name, conclusion }) => `- ${name} (${conclusion})`).join("\n");
	const body = `Failed last night:\n\n${list}\n\nRun: ${run}`;
	if (issue !== undefined) return { kind: "comment", issue, body };
	return {
		kind: "open",
		title: ALERT_TITLE,
		body: `${body}\n\nEach new failure adds a comment here. The issue closes by itself after a night that passes.`,
	};
}
