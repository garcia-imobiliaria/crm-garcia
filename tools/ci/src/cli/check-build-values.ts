// Fails when one of the named environment values is empty, before a build bakes it into an image.
// Usage: NOME=valor bun tools/ci/src/cli/check-build-values.ts NOME [OUTRO ...]
import { valoresAusentes } from "../build-values";

const ausentes = valoresAusentes(process.env, process.argv.slice(2));
for (const nome of ausentes)
	console.log(`::error::${nome} is empty: set it in the repository's secrets or variables.`);
if (ausentes.length > 0) process.exit(1);
