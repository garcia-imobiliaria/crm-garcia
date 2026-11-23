import pool from "@crm/domain/src/comum/pool";

/**
 * Runs a command-line script: prints the error message instead of a stack, marks the process
 * as failed and always closes the database pool so the process can exit.
 *
 * @param principal - The script's main function.
 */
export async function executarScript(principal: () => Promise<unknown>): Promise<void> {
	try {
		await principal();
	} catch (erro) {
		console.error(erro instanceof Error ? erro.message : erro);
		process.exitCode = 1;
	} finally {
		await pool.end();
	}
}
