import { readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, test } from "vitest";

const root = join(import.meta.dirname, "../../..");
const text = (relative: string) => readFileSync(join(root, relative), "utf8");

/** A GitHub Actions step, reduced to what the tests look at. */
interface Step {
	id?: string;
	name?: string;
	uses?: string;
	run?: string;
	if?: string;
	with?: Record<string, unknown>;
	env?: Record<string, string>;
}

/** A GitHub Actions job, reduced to what the tests look at. */
interface Job {
	"runs-on"?: string;
	"needs"?: string | string[];
	"if"?: string;
	"steps": Step[];
}

/** A workflow file, reduced to what the tests look at. */
interface Workflow {
	on: Record<string, unknown>;
	concurrency?: { "group": string; "cancel-in-progress"?: boolean };
	defaults?: { run?: { shell?: string } };
	jobs: Record<string, Job>;
}

/**
 * Parses a workflow file.
 *
 * @param relative - Path from the repository root.
 *
 * @returns The workflow.
 */
function workflow(relative: string): Workflow {
	return Bun.YAML.parse(text(relative)) as Workflow;
}

const needs = (job: Job | undefined) => [job?.needs ?? []].flat();
const commands = (job: Job | undefined) =>
	(job?.steps ?? []).map((step) => step.run ?? "").join("\n");

describe("ci.yml stages", () => {
	const ciWorkflow = workflow(".github/workflows/ci.yml");

	test("has verify, integration and e2e stages chained with needs", () => {
		expect(Object.keys(ciWorkflow.jobs)).toEqual(
			expect.arrayContaining(["verify", "integration", "e2e"]),
		);
		expect(needs(ciWorkflow.jobs.integration)).toContain("verify");
		expect(needs(ciWorkflow.jobs.e2e)).toContain("integration");
	});

	test("verify runs format, lint, types, unit tests and build", () => {
		const run = commands(ciWorkflow.jobs.verify);
		for (const step of ["format:check", "lint", "check", "test", "build"])
			expect(run).toContain(`bun run ${step}`);
	});

	test("verify fails when the Drizzle schema has changes without a committed migration", () => {
		const run = commands(ciWorkflow.jobs.verify);
		expect(run).toContain("bun run db:generate");
		expect(run).toContain("git status --porcelain packages/database/migrations");
	});

	test("integration builds once, then runs stack, in-process and smoke tests", () => {
		const run = commands(ciWorkflow.jobs.integration);
		expect(run.indexOf("bun run build")).toBeGreaterThanOrEqual(0);
		expect(run.indexOf("test:stack")).toBeGreaterThan(run.indexOf("bun run build"));
		expect(run).toContain("test:integration");
		expect(run).toContain("test:smoke");
		expect(run).not.toContain("test:e2e");
	});

	test("e2e runs the browser suite and uploads traces on failure", () => {
		const job = ciWorkflow.jobs.e2e;
		expect(commands(job)).toContain("test:e2e");
		const upload = job?.steps.find((step) => step.uses?.startsWith("actions/upload-artifact"));
		expect(upload?.if).toBe("failure()");
	});

	test("every stage after verify has the database and mail services it needs", () => {
		const raw = text(".github/workflows/ci.yml");
		expect(raw).toContain("postgres:16");
		expect(raw).toContain("axllent/mailpit");
	});

	test("integration installs LibreOffice from cached packages, keyed on the runner image", () => {
		const steps = ciWorkflow.jobs.integration?.steps ?? [];
		const posicao = (busca: (step: Step) => boolean) => steps.findIndex(busca);
		const restaurar = posicao((step) => step.uses?.startsWith("actions/cache/restore@") ?? false);
		const instalar = posicao((step) => (step.run ?? "").includes("libreoffice-writer-nogui"));
		const guardar = posicao((step) => step.uses?.startsWith("actions/cache/save@") ?? false);
		expect(restaurar).toBeGreaterThanOrEqual(0);
		expect(instalar).toBeGreaterThan(restaurar);
		// Saved right after the install, so a failing test run still keeps the packages.
		expect(guardar).toBe(instalar + 1);
		const pasta = steps[restaurar]?.with?.path;
		expect(steps[guardar]?.with?.path).toBe(pasta);
		const chave = String(steps[restaurar]?.with?.key);
		const [, origem = ""] = /steps\.([\w-]+)\.outputs/.exec(chave) ?? [];
		expect(steps.find((step) => step.id === origem)?.run).toContain("$ImageVersion");
		expect(steps[guardar]?.with?.key).toBe(steps[restaurar]?.with?.key);
		expect(steps[guardar]?.if).toContain("cache-hit != 'true'");
		const run = steps[instalar]?.run ?? "";
		expect(run).toContain("--download-only");
		expect(run).toContain("Acquire::Retries");
	});

	test("caches the Bun install cache and the Playwright browsers", () => {
		const raw = text(".github/workflows/ci.yml");
		expect(raw).toContain("~/.bun/install/cache");
		expect(raw).toContain("~/.cache/ms-playwright");
	});
});

describe("ci.yml test-first guard", () => {
	const guard = workflow(".github/workflows/ci.yml").jobs.guard;

	test("runs only on pull requests, with full history and the labels", () => {
		expect(guard?.if).toContain("pull_request");
		const checkout = guard?.steps.find((step) => step.uses?.startsWith("actions/checkout"));
		expect(checkout?.with?.["fetch-depth"]).toBe(0);
		const guardStep = guard?.steps.find((step) => (step.run ?? "").includes("test-change-guard"));
		expect(guardStep?.env?.GUARD_BASE).toContain("base");
		expect(guardStep?.env?.GUARD_LABELS).toContain("labels");
	});
});

describe("runners and actions", () => {
	const arquivos = [
		".github/workflows/ci.yml",
		".github/workflows/nightly.yml",
		".github/workflows/preview.yml",
		".github/workflows/import-imobzi.yml",
		".github/workflows/release.yml",
	];
	const jobs = () => arquivos.flatMap((arquivo) => Object.values(workflow(arquivo).jobs));
	// First major of each action that runs on Node 24; Node 20 is deprecated on the runners.
	const minimo: Record<string, number> = {
		"actions/checkout": 5,
		"actions/cache": 5,
		"actions/upload-artifact": 6,
	};

	test("every job runs on a pinned Ubuntu image, not ubuntu-latest", () => {
		for (const job of jobs()) expect(job["runs-on"]).toBe("ubuntu-24.04");
	});

	test("GitHub's own actions are on a Node 24 major", () => {
		const usadas = jobs().flatMap((job) =>
			job.steps.flatMap((step) => (step.uses ? [step.uses] : [])),
		);
		for (const uso of usadas) {
			const [acao = "", versao = ""] = uso.split("@");
			const menor = minimo[acao];
			if (menor === undefined) continue;
			expect(Number(versao.replace(/^v/, "")), uso).toBeGreaterThanOrEqual(menor);
		}
		expect(usadas.some((uso) => uso.startsWith("actions/checkout@"))).toBe(true);
	});
});

describe("nightly.yml", () => {
	const nightly = () => workflow(".github/workflows/nightly.yml");

	test("runs on a schedule and on demand", () => {
		expect(Object.keys(nightly().on)).toEqual(
			expect.arrayContaining(["schedule", "workflow_dispatch"]),
		);
	});

	test("repeats the browser suite to surface flaky tests and audits dependencies", () => {
		const run = Object.values(nightly().jobs)
			.map((job) => commands(job))
			.join("\n");
		// Three fresh stacks, not `--repeat-each`: the login limiter is per process and would
		// answer 429 before the third repetition.
		expect(run).toMatch(
			/for \w+ in 1 2 3; do bun run --filter @crm\/e2e test:e2e \|\| exit 1; done/,
		);
		expect(run).toContain("bun audit");
	});
});

describe("playwright projects", () => {
	const config = text("e2e/playwright.config.ts");

	test("never retries: a flaky test must be fixed, not rerun", () => {
		expect(config).not.toMatch(/retries\s*:\s*[1-9]/);
	});

	test("runs chromium everywhere, and firefox and a phone viewport on the @smoke tests", () => {
		expect(config).toMatch(/name:\s*"chromium"/);
		expect(config).toMatch(/name:\s*"firefox"[\s\S]*?grep:\s*\/@smoke\//);
		expect(config).toMatch(/name:\s*"mobile"[\s\S]*?grep:\s*\/@smoke\//);
		expect(config).toContain("Pixel 7");
	});
});

describe("preview.yml", () => {
	const preview = () => workflow(".github/workflows/preview.yml");
	const deploy = () => preview().jobs.deploy;
	const cleanup = () => preview().jobs.cleanup;
	const position = (job: Job | undefined, find: (step: Step) => boolean) =>
		(job?.steps ?? []).findIndex(find);

	test("runs for pull requests into dev, including when they close, and for pushes to dev", () => {
		const triggers = preview().on as {
			pull_request?: { branches?: string[]; types?: string[] };
			push?: { branches?: string[] };
		};
		expect(triggers.pull_request?.branches).toEqual(["dev"]);
		expect(triggers.pull_request?.types).toEqual(
			expect.arrayContaining(["opened", "synchronize", "reopened", "closed"]),
		);
		expect(triggers.push?.branches).toEqual(["dev"]);
	});

	test("every run step fails when any command in a pipe fails", () => {
		// GitHub's default `bash -e {0}` has no pipefail: `vercel deploy | tail -n 1` would hide a
		// failed build behind the URL the CLI prints before building. `shell: bash` adds pipefail.
		expect(preview().defaults?.run?.shell).toBe("bash");
	});

	test("one deployment per branch at a time", () => {
		expect(preview().concurrency?.group).toContain("github.head_ref || github.ref_name");
	});

	test("deploy skips closed pull requests and forks, which have no secrets", () => {
		const condition = deploy()?.if ?? "";
		expect(condition).toContain("github.event.action != 'closed'");
		expect(condition).toContain(
			"github.event.pull_request.head.repo.full_name == github.repository",
		);
	});

	test("Dependabot's pull requests get no preview and nothing to clean up: they have no secrets", () => {
		// The author, not `github.actor`: a person may be the one who closes the pull request.
		const author = "github.event.pull_request.user.login != 'dependabot[bot]'";
		expect(deploy()?.if).toContain(author);
		expect(cleanup()?.if).toContain(author);
	});

	test("names come from the tested CLI, and the database branch is created from dev", () => {
		const job = deploy();
		const names = job?.steps.find((step) => (step.run ?? "").includes("preview-names.ts"));
		expect(names?.id).toBe("names");
		const neon = job?.steps.find((step) =>
			step.uses?.startsWith("neondatabase/create-branch-action@"),
		);
		expect(neon?.with?.branch_name).toBe("${{ steps.names.outputs.neon_branch }}");
		expect(neon?.with?.parent_branch).toBe("dev");
	});

	test("migrates the branch database, then deploys the API, then the panel pointing at it", () => {
		const job = deploy();
		const migrate = position(job, (step) => (step.run ?? "").includes("bun run db:migrate"));
		const api = position(job, (step) => step.id === "api");
		const web = position(job, (step) => step.id === "web");
		const alias = position(job, (step) => (step.run ?? "").includes("alias set"));
		expect(migrate).toBeGreaterThan(-1);
		expect(api).toBeGreaterThan(migrate);
		expect(web).toBeGreaterThan(api);
		expect(alias).toBeGreaterThan(web);
		const steps = job?.steps ?? [];
		// Migrations take the direct connection; the deployed app takes the pooled one.
		expect(steps[migrate]?.env?.DATABASE_URL).toContain("outputs.db_url }}");
		expect(steps[api]?.run).toContain("outputs.db_url_pooled");
		expect(steps[web]?.run).toContain("steps.api.outputs.url");
		expect(steps[web]?.run).toContain("API_PROTECTION_BYPASS");
		expect(steps[alias]?.run).toContain("steps.names.outputs.panel_host");
	});

	test("checks the API with the bypass before the panel, and the panel through its host", () => {
		const job = deploy();
		const api = position(job, (step) => step.id === "api");
		const apiCheck = position(job, (step) => (step.run ?? "").includes("/health"));
		const web = position(job, (step) => step.id === "web");
		const alias = position(job, (step) => (step.run ?? "").includes("alias set"));
		const panelCheck = position(job, (step) => (step.run ?? "").includes("/api/login/config"));
		expect(apiCheck).toBeGreaterThan(api);
		expect(web).toBeGreaterThan(apiCheck);
		expect(panelCheck).toBeGreaterThan(alias);
		const steps = job?.steps ?? [];
		expect(steps[apiCheck]?.run).toContain("x-vercel-protection-bypass");
		expect(steps[apiCheck]?.run).toContain("--fail");
		expect(steps[panelCheck]?.run).toContain("steps.names.outputs.panel_host");
		expect(steps[panelCheck]?.run).toContain("--fail");
	});

	test("prints the API's runtime logs when a deployment fails", () => {
		const logs = deploy()?.steps.find((step) => (step.run ?? "").includes("logs"));
		expect(logs?.if).toBe("failure() && steps.api.outputs.url");
		expect(logs?.run).toContain("steps.api.outputs.url");
		expect(logs?.env?.VERCEL_PROJECT_ID).toContain("VERCEL_PROJECT_ID_API");
	});

	test("deploys with a pinned Vercel CLI", () => {
		const run = commands(deploy());
		expect(run).not.toMatch(/vercel@latest/);
		expect(run).toMatch(/vercel@\d+\.\d+\.\d+/);
	});

	test("cleanup runs only when a pull request closes and deletes its preview database", () => {
		const job = cleanup();
		expect(job?.if).toContain("github.event.action == 'closed'");
		const neon = job?.steps.find((step) =>
			step.uses?.startsWith("neondatabase/delete-branch-action@"),
		);
		expect(String(neon?.with?.branch)).toContain("steps.names.outputs.neon_branch");
		// The name comes from the pull request's own branch, never dev: staging is not deleted.
		const names = job?.steps.find((step) => (step.run ?? "").includes("preview-names.ts"));
		expect(names?.env?.PREVIEW_BRANCH).toBe("${{ github.head_ref }}");
	});
});

describe("import-imobzi.yml", () => {
	const importacao = () => workflow(".github/workflows/import-imobzi.yml");
	const job = () => importacao().jobs.import;

	test("runs only by hand, and only from dev", () => {
		expect(Object.keys(importacao().on)).toEqual(["workflow_dispatch"]);
		expect(job()?.if).toBe("github.ref == 'refs/heads/dev'");
	});

	test("runs one at a time, in its own group: preview.yml cancels what runs in preview-dev", () => {
		expect(importacao().concurrency?.group).toBe("import-imobzi");
		expect(importacao().concurrency?.["cancel-in-progress"]).toBe(false);
	});

	test("migrates and imports into the Neon branch dev, over the direct connection", () => {
		const steps = job()?.steps ?? [];
		const neon = steps.find((step) => step.uses?.startsWith("neondatabase/create-branch-action@"));
		expect(neon?.id).toBe("neon");
		expect(neon?.with?.branch_name).toBe("dev");
		const migrate = steps.findIndex((step) => (step.run ?? "").includes("bun run db:migrate"));
		const run = steps.findIndex((step) => (step.run ?? "").includes("importar-"));
		expect(migrate).toBeGreaterThan(-1);
		expect(run).toBeGreaterThan(migrate);
		expect(steps[run]?.env?.DATABASE_URL).toBe("${{ steps.neon.outputs.db_url }}");
	});

	test("runs only the anonymizing import, and gives the Imobzi key to that step alone", () => {
		const steps = job()?.steps ?? [];
		const scripts = commands(job()).match(/imobzi\/[\w-]+\.ts/g);
		expect(scripts).toEqual(["imobzi/importar-anonimizado.ts"]);
		const comChave = steps.filter((step) => step.env?.IMOBZI_SECRET_KEY !== undefined);
		expect(comChave).toHaveLength(1);
		expect(comChave[0]?.run).toContain("importar-anonimizado.ts");
	});

	test("keeps nothing: no artifact and no cache of what it downloaded", () => {
		const usados = (job()?.steps ?? []).map((step) => step.uses ?? "");
		expect(usados.some((uso) => uso.startsWith("actions/upload-artifact"))).toBe(false);
	});
});

describe("release.yml", () => {
	const release = () => workflow(".github/workflows/release.yml");
	const job = () => release().jobs.release;

	test("runs on pushes to main, one at a time and never cancelled", () => {
		expect(release().on).toEqual({ push: { branches: ["main"] } });
		expect(release().concurrency?.["cancel-in-progress"]).toBe(false);
	});

	test("does nothing when the version already has a release", () => {
		const steps = job()?.steps ?? [];
		const guard = steps.find((step) => step.id === "guard");
		expect(guard?.run).toContain("gh release list");
		const publish = steps.find((step) => (step.run ?? "").includes("gh release create"));
		expect(publish?.if).toBe("steps.guard.outputs.exists == 'false'");
	});

	test("checks the changelog, then tags the merged commit with its notes", () => {
		const run = commands(job());
		expect(run.indexOf("release-notes.ts")).toBeGreaterThan(-1);
		expect(run.indexOf("gh release create")).toBeGreaterThan(run.indexOf("release-notes.ts"));
		expect(run).toContain('--target "$GITHUB_SHA"');
		expect(run).toContain("--notes-file");
	});
});
