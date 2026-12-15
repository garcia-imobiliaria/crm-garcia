// Prints the Neon branch, panel host and storage prefix of a deployment as GitHub step outputs. Usage:
//   PREVIEW_BRANCH=feat/x PREVIEW_PREFIX=crm-garcia bun tools/ci/src/cli/preview-names.ts
import { appendFileSync } from "node:fs";

import { previewNames } from "../preview-names";

const branch = process.env.PREVIEW_BRANCH ?? "";
const prefix = process.env.PREVIEW_PREFIX ?? "";
const names = previewNames({ branch, prefix });
const lines = [
	`environment=${names.environment}`,
	`neon_branch=${names.neonBranch}`,
	`panel_host=${names.panelHost}`,
	`storage_prefix=${names.storagePrefix}`,
].join("\n");
console.log(lines);
if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, `${lines}\n`);
