import { describe, expect, test } from "vitest";

import { ALERT_TITLE, nightlyAlert, openAlert } from "../src/nightly-alert";

const run = "https://github.com/dono/repo/actions/runs/1";
const passed = { name: "Audit", conclusion: "success" };
const failed = { name: "Browser suite", conclusion: "failure" };

describe("nightlyAlert", () => {
	test("opens an issue naming the jobs that failed, with the run's link", () => {
		const action = nightlyAlert([passed, failed], undefined, run);
		expect(action).toMatchObject({ kind: "open", title: ALERT_TITLE });
		expect(action.kind === "open" && action.body).toContain("Browser suite");
		expect(action.kind === "open" && action.body).not.toContain("Audit");
		expect(action.kind === "open" && action.body).toContain(run);
	});

	test("comments on the open issue instead of opening another", () => {
		expect(nightlyAlert([failed], 12, run)).toMatchObject({ kind: "comment", issue: 12 });
	});

	test("closes the open issue after a clean night", () => {
		expect(nightlyAlert([passed], 12, run)).toMatchObject({ kind: "close", issue: 12 });
	});

	test("does nothing on a clean night without an open issue", () => {
		expect(nightlyAlert([passed], undefined, run)).toEqual({ kind: "none" });
	});

	test("a job that timed out or was cancelled is a failure; the running alert job is not", () => {
		const jobs = [
			{ name: "Slow", conclusion: "timed_out" },
			{ name: "Stopped", conclusion: "cancelled" },
			{ name: "Alert", conclusion: "" },
			{ name: "Optional", conclusion: "skipped" },
		];
		const action = nightlyAlert(jobs, undefined, run);
		expect(action.kind === "open" && action.body).toMatch(/Slow[\s\S]*Stopped/);
		expect(action.kind === "open" && action.body).not.toMatch(/Alert|Optional/);
	});
});

describe("openAlert", () => {
	test("finds only the issue the workflow itself opened", () => {
		const issues = [
			{ number: 1, title: ALERT_TITLE, author: { login: "alguem" } },
			{ number: 2, title: "Outra", author: { login: "app/github-actions" } },
			{ number: 3, title: ALERT_TITLE, author: { login: "app/github-actions" } },
		];
		expect(openAlert(issues)).toBe(3);
		expect(openAlert(issues.slice(0, 2))).toBeUndefined();
	});
});
