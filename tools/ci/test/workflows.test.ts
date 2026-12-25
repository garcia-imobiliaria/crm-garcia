import { spawnSync } from "node:child_process";
import {
	chmodSync,
	mkdirSync,
	mkdtempSync,
	readdirSync,
	readFileSync,
	writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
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
	"container"?: string | { image: string; options?: string };
	"services"?: Record<string, unknown>;
	"env"?: Record<string, string>;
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

	test("has verify, integration and e2e stages that run side by side", () => {
		expect(Object.keys(ciWorkflow.jobs)).toEqual(
			expect.arrayContaining(["verify", "integration", "e2e"]),
		);
		for (const nome of ["guard", "verify", "mudanca"])
			expect(needs(ciWorkflow.jobs[nome]), nome).toEqual([]);
		for (const nome of ["integration", "e2e"])
			expect(needs(ciWorkflow.jobs[nome]), nome).toEqual(["mudanca"]);
	});

	test("only a release/* pull request into dev may skip the slow jobs, and any doubt runs them", () => {
		const mudanca = ciWorkflow.jobs.mudanca;
		// Skipped at once for every other pull request, so nobody else waits for it.
		expect(mudanca?.if).toContain("github.base_ref == 'dev'");
		expect(mudanca?.if).toContain("startsWith(github.head_ref, 'release/')");
		expect(commands(mudanca)).toContain("release-diff.ts");
		for (const nome of ["integration", "e2e"])
			// `!cancelled()`: the job also runs when `mudanca` was skipped or failed.
			expect(ciWorkflow.jobs[nome]?.if, nome).toBe(
				"${{ !cancelled() && needs.mudanca.outputs.so_notas != 'true' }}",
			);
		expect(ciWorkflow.jobs.verify?.if).toBeUndefined();
	});

	test("runs on pull requests to main and dev; a push repeats code a pull request already tested", () => {
		const gatilhos = ciWorkflow.on as {
			push?: unknown;
			pull_request?: { branches?: string[] };
		};
		expect(gatilhos.pull_request?.branches).toEqual(["main", "dev"]);
		expect(gatilhos.push).toBeUndefined();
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

	test("integration converts with the same LibreOffice packages as the production image", () => {
		// Production had Writer only, so the vistoria spreadsheet never became a PDF there.
		const pacotes = (arquivo: string) =>
			[...new Set(text(arquivo).match(/libreoffice-[a-z]+-nogui/g))].sort();
		expect(pacotes("deploy/api.Dockerfile")).toEqual([
			"libreoffice-calc-nogui",
			"libreoffice-writer-nogui",
		]);
		expect(pacotes(".github/workflows/ci.yml")).toEqual(pacotes("deploy/api.Dockerfile"));
	});

	test("pulls every service and container image from outside Docker Hub", () => {
		// Docker Hub refused the runners' pulls (unauthorized, then too many failed logins) on
		// 2026-12-16, failing CI before any test ran. An image name with no registry host is Docker Hub.
		// ECR Public refused them three times on 2026-12-24 ("toomanyrequests: Data limit exceeded").
		for (const arquivo of [".github/workflows/ci.yml", ".github/workflows/nightly.yml"]) {
			const raw = text(arquivo);
			const imagens = [
				...[...raw.matchAll(/^\s*image:\s*(\S+)/gm)].map(([, imagem]) => imagem),
				...[...raw.matchAll(/docker run\b[^\n]*?\s([\w.-]+(?:\/[\w.-]+)+:[\w.-]+)/g)].map(
					([, imagem]) => imagem,
				),
			];
			expect(imagens.length, arquivo).toBeGreaterThan(0);
			for (const imagem of imagens) {
				const registro = imagem?.split("/")[0];
				expect(registro, `${arquivo}: ${String(imagem)}`).toMatch(/\./);
				expect(registro, `${arquivo}: ${String(imagem)}`).not.toBe("public.ecr.aws");
			}
		}
	});

	test("caches the Bun install cache", () => {
		expect(text(".github/workflows/ci.yml")).toContain("~/.bun/install/cache");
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
		".github/workflows/release.yml",
		".github/workflows/deploy.yml",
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

	test("keeps main's browser caches warm: a pull request can only read those of its base and main", () => {
		const caches = (job: Job | undefined) =>
			(job?.steps ?? [])
				.filter((step) => step.uses?.startsWith("actions/cache@"))
				.map((step) => step.with);
		const daNoite = caches(nightly().jobs.flaky);
		expect(daNoite).toHaveLength(2);
		expect(daNoite).toEqual(caches(workflow(".github/workflows/ci.yml").jobs.e2e));
	});

	test("opens every page slowly, looking for loading defects", () => {
		const passo = nightly().jobs.flaky?.steps.find((step) => step.run?.includes("noturno-*"));
		expect(passo?.env?.E2E_NOTURNO).toBe("1");
	});

	test("reports the night to one issue even when a job fails, and only for the default branch", () => {
		const { alert, ...outros } = nightly().jobs;
		expect(needs(alert).toSorted()).toEqual(Object.keys(outros).toSorted());
		expect(alert?.if).toContain("always()");
		expect(alert?.if).toContain("default_branch");
		expect(commands(alert)).toContain("nightly-alert.ts");
	});
});

describe("browser jobs", () => {
	const jobs = {
		"ci.yml e2e": workflow(".github/workflows/ci.yml").jobs.e2e,
		"nightly.yml flaky": workflow(".github/workflows/nightly.yml").jobs.flaky,
	};
	const [, versao] = /"playwright": \["playwright@([\d.]+)"/.exec(text("bun.lock")) ?? [];

	test("run in the Playwright image of the locked version, so no browser or apt install", () => {
		// `playwright install --with-deps` fetched 50 MB from Ubuntu's mirror at 183 kB/s on
		// 2026-12-16 and took 4.6 min. The image already has the browsers and their libraries.
		expect(versao).toMatch(/^\d+\.\d+\.\d+$/);
		for (const [nome, job] of Object.entries(jobs)) {
			const container =
				typeof job?.container === "string" ? { image: job.container } : job?.container;
			expect(container?.image, nome).toBe(`mcr.microsoft.com/playwright:v${String(versao)}-noble`);
			expect(commands(job), nome).not.toContain("playwright install");
			expect(commands(job), nome).not.toContain("apt-get");
		}
	});

	test("keep their own Bun cache: a host cache unpacks outside the container's paths", () => {
		const chaves = workflow(".github/workflows/ci.yml").jobs;
		const chave = (job: Job | undefined) =>
			String(job?.steps.find((step) => step.with?.path === "~/.bun/install/cache")?.with?.key);
		expect(chave(jobs["ci.yml e2e"])).toMatch(/^bun-playwright-/);
		for (const nome of ["verify", "integration"])
			expect(chave(chaves[nome]), nome).not.toMatch(/^bun-playwright-/);
	});

	test("reach the database and Mailpit by service name, as a container job must", () => {
		for (const [nome, job] of Object.entries(jobs)) {
			const servicos = Object.keys(job?.services ?? {});
			expect(servicos, nome).toContain(job?.env?.DB_HOST);
			expect(servicos, nome).toContain(job?.env?.CRM_SMTP_HOST);
			expect(servicos, nome).toContain(new URL(job?.env?.MAILPIT_URL ?? "http://x").hostname);
		}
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

	test("runs the accessibility spec again with the system in dark mode, which the panel follows", () => {
		expect(config).toMatch(
			/name:\s*"escuro"[\s\S]*?testMatch:\s*"acessibilidade\.spec\.ts"[\s\S]*?colorScheme:\s*"dark"/,
		);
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

	test("the API stores files on S3 under the branch's prefix, checked before the panel", () => {
		const job = deploy();
		const steps = job?.steps ?? [];
		const api = position(job, (step) => step.id === "api");
		const storageCheck = position(job, (step) =>
			(step.run ?? "").includes("/health/armazenamento"),
		);
		const web = position(job, (step) => step.id === "web");
		const run = steps[api]?.run ?? "";
		expect(run).toContain("ARMAZENAMENTO=s3");
		expect(run).toContain("ARMAZENAMENTO_PREFIXO=${{ steps.names.outputs.storage_prefix }}");
		for (const nome of ["S3_ENDPOINT", "S3_BUCKET", "S3_ACCESS_KEY_ID", "S3_SECRET_ACCESS_KEY"]) {
			expect(run).toContain(`--env ${nome}=`);
			expect(steps[api]?.env?.[nome]).toBe(`\${{ secrets.${nome} }}`);
		}
		expect(storageCheck).toBeGreaterThan(api);
		expect(web).toBeGreaterThan(storageCheck);
		expect(steps[storageCheck]?.run).toContain("x-vercel-protection-bypass");
		expect(steps[storageCheck]?.run).toContain("--fail");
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

describe("dependabot.yml", () => {
	test("keeps xmldom on 0.8: 0.9 changes the API the contracts use, so it gets its own change", () => {
		const config = Bun.YAML.parse(text(".github/dependabot.yml")) as {
			updates: { "package-ecosystem": string; "ignore"?: unknown[] }[];
		};
		const bun = config.updates.find((update) => update["package-ecosystem"] === "bun");
		expect(bun?.ignore).toContainEqual({
			"dependency-name": "@xmldom/xmldom",
			"update-types": ["version-update:semver-major", "version-update:semver-minor"],
		});
	});
});

describe("deploy.yml", () => {
	const deploy = () => workflow(".github/workflows/deploy.yml");

	test("runs on pushes to main and by hand, one at a time and never cancelled", () => {
		expect(Object.keys(deploy().on).sort()).toEqual(["push", "workflow_dispatch"]);
		expect(deploy().on.push).toEqual({ branches: ["main"] });
		expect(deploy().concurrency?.["cancel-in-progress"]).toBe(false);
	});

	test("a rollback skips the build and deploys the images already published for that commit", () => {
		expect(deploy().jobs.imagens?.if).toBe("inputs.versao == ''");
		expect(needs(deploy().jobs.servidor)).toEqual(["imagens"]);
		expect(deploy().jobs.servidor?.if).toContain("needs.imagens.result == 'skipped'");
	});

	test("fails before building when a value baked into the panel image is empty", () => {
		const passos = deploy().jobs.imagens?.steps ?? [];
		const guarda = passos.findIndex((step) => (step.run ?? "").includes("check-build-values.ts"));
		const painel = passos.findIndex((step) => step.name === "Panel");
		const api = passos.findIndex((step) => step.name === "API");
		expect(guarda).toBeGreaterThan(-1);
		expect(guarda).toBeLessThan(Math.min(painel, api));
		const run = passos[guarda]?.run ?? "";
		for (const nome of [
			"NEXT_PUBLIC_GOOGLE_MAPS_API_KEY",
			"NEXT_PUBLIC_GOOGLE_MAPS_MAP_ID",
			"NEXT_PUBLIC_SITE_URL",
		])
			expect(run).toContain(nome);
		// The guard checks the same expressions the panel build receives.
		const argumentos = String(passos[painel]?.with?.["build-args"]).split("\n");
		for (const [nome, valor] of Object.entries(passos[guarda]?.env ?? {}))
			expect(argumentos, nome).toContain(`${nome}=${valor}`);
	});

	test("pins the server's host key and copies the deploy files of the same version", () => {
		const servidor = deploy().jobs.servidor;
		const checkout = servidor?.steps.find((step) => step.uses?.startsWith("actions/checkout@"));
		expect(checkout?.with?.ref).toBe("${{ env.VERSAO }}");
		const run = commands(servidor);
		expect(run).toContain("StrictHostKeyChecking=yes");
		expect(run).not.toContain("StrictHostKeyChecking=no");
	});

	test("keeps the new version only when every service came up healthy", () => {
		const run = commands(deploy().jobs.servidor);
		expect(run.indexOf("mv /etc/crm-garcia/versao.env.novo")).toBeGreaterThan(
			run.indexOf("up -d --wait"),
		);
		expect(run).toContain("docker logout ghcr.io");
	});

	describe("the step that updates the server", () => {
		const TOKEN = "token-do-workflow";
		const passo = () =>
			deploy().jobs.servidor?.steps.find((step) => step.name === "Pull the images and restart");

		/** An ssh call recorded by the fake `ssh`: the remote command and what it got on stdin. */
		interface ChamadaSsh {
			comando: string;
			entrada: string;
		}

		/**
		 * Runs the step's script with a fake `ssh` that records each call instead of connecting.
		 *
		 * @param falharImplantacao - Makes the call that runs the deploy script exit with 1.
		 *
		 * @returns The step's exit status and the ssh calls, in order.
		 */
		function rodarPasso(falharImplantacao = false) {
			const pasta = mkdtempSync(join(tmpdir(), "deploy-ssh-"));
			const registro = join(pasta, "chamadas");
			mkdirSync(registro);
			writeFileSync(
				join(pasta, "ssh"),
				[
					"#!/usr/bin/env bash",
					'comando="${@: -1}"',
					'numero=$(find "$REGISTRO" -name "*.cmd" | wc -l)',
					`printf '%s' "$comando" >"$REGISTRO/$numero.cmd"`,
					'cat >"$REGISTRO/$numero.in"',
					'[[ -z $FALHAR_IMPLANTACAO || $comando != *"bash -s"* ]] || exit 1',
				].join("\n"),
			);
			chmodSync(join(pasta, "ssh"), 0o755);
			const resultado = spawnSync(
				"bash",
				["--noprofile", "--norc", "-eo", "pipefail", "-c", passo()?.run ?? ""],
				{
					encoding: "utf8",
					env: {
						PATH: `${pasta}:${process.env.PATH ?? ""}`,
						REGISTRO: registro,
						FALHAR_IMPLANTACAO: falharImplantacao ? "1" : "",
						GHCR_TOKEN: TOKEN,
						SERVIDOR: "crm@192.0.2.10",
						VERSAO: "a".repeat(40),
						IMAGEM: "ghcr.io/dono/repo",
						GITHUB_ACTOR: "dono",
					},
				},
			);
			const total = readdirSync(registro).filter((arquivo) => arquivo.endsWith(".cmd")).length;
			const chamadas: ChamadaSsh[] = Array.from({ length: total }, (_, numero) => ({
				comando: readFileSync(join(registro, `${String(numero)}.cmd`), "utf8"),
				entrada: readFileSync(join(registro, `${String(numero)}.in`), "utf8"),
			}));
			return { status: resultado.status, chamadas };
		}

		test("logs the server in to the registry with the workflow token on stdin", () => {
			const { status, chamadas } = rodarPasso();
			expect(status).toBe(0);
			const login = chamadas.findIndex((chamada) =>
				chamada.comando.includes("docker login ghcr.io"),
			);
			expect(chamadas[login]?.comando).toContain("--password-stdin");
			expect(chamadas[login]?.entrada).toBe(`${TOKEN}\n`);
			const implantacao = chamadas.findIndex((chamada) => chamada.comando.includes("bash -s"));
			expect(chamadas[implantacao]?.entrada).toContain("crm pull");
			expect(login).toBeGreaterThanOrEqual(0);
			expect(login).toBeLessThan(implantacao);
			expect(chamadas.every((chamada) => !chamada.comando.includes(TOKEN))).toBe(true);
		});

		test("logs the server out of the registry even when the deploy fails", () => {
			const { status, chamadas } = rodarPasso(true);
			expect(status).not.toBe(0);
			expect(chamadas.at(-1)?.comando).toContain("docker logout ghcr.io");
		});

		test("removes the images of earlier deploys, not only the untagged ones", () => {
			const { chamadas } = rodarPasso();
			const implantacao = chamadas.find((chamada) => chamada.comando.includes("bash -s"));
			expect(implantacao?.entrada).toMatch(/docker image prune -af\b/);
		});

		describe("the script it runs on the server", () => {
			/** How the fake server is set up for one run. */
			interface Servidor {
				bancoNoAr: boolean;
				tabelas: number;
				backupFalha?: boolean;
			}

			/**
			 * Runs the deploy script that the step sends to the server, with a fake `docker` and a fake
			 * `backup.sh`, and the server's folders moved to a temporary one.
			 *
			 * @param servidor - Whether the database is running, how many tables it has and whether
			 *   the backup fails.
			 *
			 * @returns Exit status, output and the commands run, in order.
			 */
			function rodarNoServidor(servidor: Servidor) {
				const roteiro = rodarPasso().chamadas.find((chamada) =>
					chamada.comando.includes("bash -s"),
				)?.entrada;
				const pasta = mkdtempSync(join(tmpdir(), "deploy-servidor-"));
				const config = join(pasta, "etc");
				const raiz = join(pasta, "opt");
				const bin = join(pasta, "bin");
				const registro = join(pasta, "comandos.log");
				for (const diretorio of [config, join(raiz, "deploy"), bin])
					mkdirSync(diretorio, { recursive: true });
				writeFileSync(join(config, "producao.env"), "DB_PASSWORD=teste\n");
				writeFileSync(join(config, "versao.env"), "CRM_VERSAO=antiga\n");
				writeFileSync(
					join(bin, "docker"),
					[
						"#!/usr/bin/env bash",
						'echo "docker $*" >>"$REGISTRO"',
						// Like Compose, refuse an --env-file that does not exist.
						'argumentos=("$@")',
						'for posicao in "${!argumentos[@]}"; do',
						"  if [[ ${argumentos[posicao]} == --env-file && ! -e ${argumentos[posicao + 1]} ]]; then",
						'    echo "couldn\'t find env file: ${argumentos[posicao + 1]}" >&2; exit 1',
						"  fi",
						"done",
						// Like `docker compose exec -T`, pass stdin on to the container: it reads it to the end.
						'if [[ $* == *" exec "* ]]; then cat >/dev/null; fi',
						'if [[ $* == *" ps -q db"* ]]; then [[ -z $BANCO_NO_AR ]] || echo abc123; fi',
						'if [[ $* == *"pg_tables"* ]]; then echo "$TABELAS"; fi',
						"exit 0",
					].join("\n"),
				);
				writeFileSync(
					join(raiz, "deploy", "backup.sh"),
					[
						"#!/usr/bin/env bash",
						'echo "backup.sh TZ=$TZ" >>"$REGISTRO"',
						'[[ -z $BACKUP_FALHA ]] || { echo "Outro backup está em andamento." >&2; exit 1; }',
					].join("\n"),
				);
				chmodSync(join(bin, "docker"), 0o755);
				chmodSync(join(raiz, "deploy", "backup.sh"), 0o755);
				// As on the server: `ssh ... bash -s` reads the script from stdin.
				const resultado = spawnSync("bash", ["-s"], {
					input: (roteiro ?? "")
						.replaceAll("/etc/crm-garcia", config)
						.replaceAll("/opt/crm-garcia", raiz),
					encoding: "utf8",
					env: {
						PATH: `${bin}:${process.env.PATH ?? ""}`,
						REGISTRO: registro,
						BANCO_NO_AR: servidor.bancoNoAr ? "1" : "",
						TABELAS: String(servidor.tabelas),
						BACKUP_FALHA: servidor.backupFalha ? "1" : "",
						VERSAO: "b".repeat(40),
						IMAGEM: "ghcr.io/dono/repo",
					},
				});
				const comandos = readFileSync(registro, "utf8").trim().split("\n");
				return {
					status: resultado.status,
					saida: resultado.stdout + resultado.stderr,
					comandos,
					versao: readFileSync(join(config, "versao.env"), "utf8"),
				};
			}

			const posicao = (comandos: string[], trecho: string) =>
				comandos.findIndex((comando) => comando.includes(trecho));

			test("backs up a database with tables, in Brasília time, before pulling the new images", () => {
				const { status, comandos } = rodarNoServidor({ bancoNoAr: true, tabelas: 30 });
				expect(status).toBe(0);
				expect(posicao(comandos, "backup.sh TZ=America/Sao_Paulo")).toBeGreaterThanOrEqual(0);
				expect(posicao(comandos, "backup.sh")).toBeLessThan(posicao(comandos, " pull"));
			});

			test("reloads Caddy after the services are up, so a new Caddyfile takes effect", () => {
				// The Caddyfile is a bind mount: Compose does not recreate an unchanged Caddy container,
				// and Caddy reads the file only at start or on reload.
				const { status, comandos } = rodarNoServidor({ bancoNoAr: true, tabelas: 30 });
				expect(status).toBe(0);
				const recarga = posicao(
					comandos,
					"exec -T caddy caddy reload --config /etc/caddy/Caddyfile",
				);
				expect(recarga).toBeGreaterThan(posicao(comandos, " up -d"));
			});

			test("stops before pulling and keeps the current version when the backup fails", () => {
				const { status, saida, comandos, versao } = rodarNoServidor({
					bancoNoAr: true,
					tabelas: 30,
					backupFalha: true,
				});
				expect(status).not.toBe(0);
				expect(posicao(comandos, " pull")).toBe(-1);
				expect(versao).toBe("CRM_VERSAO=antiga\n");
				expect(saida).toContain("rode de novo");
			});

			test("reads the installed version file after moving the new one into place", () => {
				const { status, saida, comandos } = rodarNoServidor({ bancoNoAr: true, tabelas: 30 });
				expect(saida).not.toContain("couldn't find env file");
				expect(status).toBe(0);
				const depoisDoUp = comandos.slice(posicao(comandos, " up -d") + 1);
				expect(depoisDoUp.filter((comando) => comando.includes("versao.env.novo"))).toEqual([]);
			});

			test("runs to the end when the database is up, though docker exec reads stdin", () => {
				const { status, comandos, versao } = rodarNoServidor({ bancoNoAr: true, tabelas: 30 });
				expect(status).toBe(0);
				expect(posicao(comandos, " up -d")).toBeGreaterThanOrEqual(0);
				expect(posicao(comandos, "image prune")).toBeGreaterThanOrEqual(0);
				expect(versao).toContain(`CRM_VERSAO=${"b".repeat(40)}`);
			});

			test("skips the backup and says so when there is no database to lose", () => {
				for (const servidor of [
					{ bancoNoAr: false, tabelas: 0 },
					{ bancoNoAr: true, tabelas: 0 },
				]) {
					const { status, saida, comandos, versao } = rodarNoServidor(servidor);
					expect(status).toBe(0);
					expect(posicao(comandos, "backup.sh")).toBe(-1);
					expect(posicao(comandos, " pull")).toBeGreaterThanOrEqual(0);
					expect(saida).toContain("sem backup");
					expect(versao).toContain(`CRM_VERSAO=${"b".repeat(40)}`);
				}
			});
		});
	});
});

describe("deploy.yml site check", () => {
	/**
	 * Runs the step that checks the panel and the site, with a fake `curl` that records each URL.
	 *
	 * @param verificarSite - Value of the `VERIFICAR_SITE` variable of the environment.
	 *
	 * @returns Exit status, output and the URLs fetched.
	 */
	function conferir(verificarSite: string) {
		const passo = workflow(".github/workflows/deploy.yml").jobs.servidor?.steps.find(
			(step) => step.name === "Check the panel and the site",
		);
		const pasta = mkdtempSync(join(tmpdir(), "deploy-curl-"));
		const registro = join(pasta, "urls.log");
		writeFileSync(join(pasta, "curl"), '#!/usr/bin/env bash\necho "${@: -1}" >>"$REGISTRO"\n');
		chmodSync(join(pasta, "curl"), 0o755);
		writeFileSync(registro, "");
		const resultado = spawnSync(
			"bash",
			["--noprofile", "--norc", "-eo", "pipefail", "-c", passo?.run ?? ""],
			{
				encoding: "utf8",
				env: {
					PATH: `${pasta}:${process.env.PATH ?? ""}`,
					REGISTRO: registro,
					CRM_ORIGEM: "https://crm.exemplo.com.br",
					SITE_ORIGEM: "https://exemplo.com.br",
					VERIFICAR_SITE: verificarSite,
				},
			},
		);
		return {
			status: resultado.status,
			saida: resultado.stdout,
			urls: readFileSync(registro, "utf8").trim().split("\n"),
		};
	}

	test("checks only the panel, with a notice, until the site's DNS points to the server", () => {
		const { status, saida, urls } = conferir("");
		expect(status).toBe(0);
		expect(urls).toEqual(["https://crm.exemplo.com.br/login"]);
		expect(saida).toMatch(/^::notice::.*VERIFICAR_SITE/m);
	});

	test("checks the panel and the site once VERIFICAR_SITE is sim", () => {
		const { status, urls } = conferir("sim");
		expect(status).toBe(0);
		expect(urls).toEqual(["https://crm.exemplo.com.br/login", "https://exemplo.com.br/"]);
	});

	test("takes VERIFICAR_SITE from the producao environment's variables", () => {
		const passo = workflow(".github/workflows/deploy.yml").jobs.servidor?.steps.find(
			(step) => step.name === "Check the panel and the site",
		);
		expect(passo?.env?.VERIFICAR_SITE).toBe("${{ vars.VERIFICAR_SITE }}");
	});
});

describe("servidor.sh", () => {
	test("its sshd settings sort before cloud-init's, since sshd keeps the first value it reads", () => {
		const arquivo = /\/etc\/ssh\/sshd_config\.d\/([\w.-]+\.conf)/.exec(
			text("deploy/servidor.sh"),
		)?.[1];
		expect(arquivo).toBeDefined();
		expect([arquivo, "50-cloud-init.conf"].sort()[0]).toBe(arquivo);
	});

	/** Runs the script's sshd check against a fake `sshd -T` that prints the given lines. */
	function conferirSshd(linhas: string[]) {
		const roteiro = text("deploy/servidor.sh");
		const bloco = roteiro.slice(
			roteiro.indexOf("sshd -t\n"),
			roteiro.indexOf("systemctl reload ssh"),
		);
		const pasta = mkdtempSync(join(tmpdir(), "servidor-sshd-"));
		const saida = join(pasta, "sshd-T.txt");
		writeFileSync(saida, `${linhas.join("\n")}\n`);
		writeFileSync(
			join(pasta, "sshd"),
			`#!/usr/bin/env bash\n[[ $1 == -T ]] && exec cat "${saida}"\nexit 0\n`,
		);
		chmodSync(join(pasta, "sshd"), 0o755);
		return spawnSync("bash", ["--noprofile", "--norc", "-euo", "pipefail", "-c", bloco], {
			encoding: "utf8",
			env: { PATH: `${pasta}:${process.env.PATH ?? ""}` },
		});
	}

	// The real `sshd -T` prints a few hundred lines; a check that stops reading at the first match
	// makes sshd die of SIGPIPE, and pipefail turns that into a false failure.
	const preenchimento = Array.from(
		{ length: 200_000 },
		(_, posicao) => `opcao${String(posicao)} valor`,
	);

	test("accepts an sshd that took the settings, however long its output", () => {
		const resultado = conferirSshd([
			"permitrootlogin no",
			"passwordauthentication no",
			"kbdinteractiveauthentication no",
			...preenchimento,
		]);
		expect(resultado.stderr).toBe("");
		expect(resultado.status).toBe(0);
	});

	test("stops when sshd kept a setting on", () => {
		const resultado = conferirSshd([
			"permitrootlogin no",
			"passwordauthentication no",
			"kbdinteractiveauthentication yes",
			...preenchimento,
		]);
		expect(resultado.status).toBe(1);
		expect(resultado.stderr).toContain("kbdinteractiveauthentication no");
	});
});
