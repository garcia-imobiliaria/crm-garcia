import { readFileSync } from "node:fs";
import path from "node:path";

import { cabecalhosDeIndexacao, cabecalhosDeSeguranca } from "./lib/configuracao";

import type { NextConfig } from "next";

const raiz = path.resolve(import.meta.dirname, "../..");
const { version } = JSON.parse(readFileSync(path.join(raiz, "package.json"), "utf8")) as {
	version: string;
};

const nextConfig: NextConfig = {
	// Dependencies are hoisted to the workspace root.
	turbopack: { root: raiz },
	poweredByHeader: false,
	// The version and the notes are read once, here, and inlined in the bundles (lib/versao.ts):
	// the production image carries neither package.json nor NOVIDADES.md at run time.
	env: {
		CRM_VERSAO: version,
		CRM_NOVIDADES: readFileSync(path.join(raiz, "NOVIDADES.md"), "utf8"),
		// Vercel builds are previews and staging: they never report errors (lib/relatos-erro.ts).
		CRM_VERCEL: process.env.VERCEL ?? "",
	},
	// deploy/web.Dockerfile ships .next/standalone: the server and only the files it traces.
	output: "standalone",
	// Vercel deployments are previews and staging: kept out of search engines.
	// Every page also says who may frame it and what it may load.
	headers: () =>
		Promise.resolve([...cabecalhosDeIndexacao(process.env), ...cabecalhosDeSeguranca(process.env)]),
};

export default nextConfig;
