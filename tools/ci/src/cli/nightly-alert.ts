// Opens, updates or closes the issue that tracks failing nightly runs.
// Usage (in the Nightly workflow, with GH_TOKEN set): bun tools/ci/src/cli/nightly-alert.ts <run id>
import { execFileSync } from "node:child_process";

import { ALERT_TITLE, nightlyAlert, openAlert } from "../nightly-alert";

import type { NightlyJob, OpenIssue } from "../nightly-alert";

const github = (...args: string[]): string => execFileSync("gh", args, { encoding: "utf8" });

const [, , runId] = process.argv;
if (runId === undefined) throw new Error("Inform the run id.");
const { jobs, url } = JSON.parse(github("run", "view", runId, "--json", "jobs,url")) as {
	jobs: NightlyJob[];
	url: string;
};
const search = `"${ALERT_TITLE}" in:title`;
const issues = JSON.parse(
	github("issue", "list", "--state", "open", "--search", search, "--json", "number,title,author"),
) as OpenIssue[];

const action = nightlyAlert(jobs, openAlert(issues), url);
console.log(action.kind);
if (action.kind === "open")
	github("issue", "create", "--title", action.title, "--body", action.body);
else if (action.kind === "comment")
	github("issue", "comment", String(action.issue), "--body", action.body);
else if (action.kind === "close")
	github("issue", "close", String(action.issue), "--comment", action.body);
