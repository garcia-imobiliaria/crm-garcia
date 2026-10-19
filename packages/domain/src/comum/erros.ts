/**
 * Erro de regra de negócio, com o status HTTP que a camada de transporte deve responder e, quando
 * houver, as mensagens por campo do formulário. A mensagem é para a pessoa, em pt-BR.
 */
export class ErroDominio extends Error {
	/**
	 * @param message - Mensagem para a pessoa.
	 * @param status - Status HTTP da resposta.
	 * @param campos - Mensagem por campo do formulário.
	 * @param options - Causa original, quando houver.
	 */
	constructor(
		message: string,
		readonly status = 400,
		readonly campos?: Record<string, string>,
		options?: ErrorOptions,
	) {
		super(message, options);
	}
}

/** Campos que o PostgreSQL (`pg`) põe no erro de uma consulta. */
interface ErroPostgres {
	code?: unknown;
	constraint?: unknown;
}

/**
 * Lê o erro do PostgreSQL de um valor capturado. O Drizzle embrulha o erro do `pg` e o guarda em
 * `cause`; consultas feitas direto no `pg` lançam o erro original.
 *
 * @param erro - Valor capturado.
 *
 * @returns O erro com os campos do PostgreSQL, ou `undefined`.
 */
function erroPostgres(erro: unknown): ErroPostgres | undefined {
	if (typeof erro !== "object" || erro === null) return undefined;
	if ("code" in erro) return erro;
	return "cause" in erro ? erroPostgres(erro.cause) : undefined;
}

/**
 * Nome da restrição de unicidade violada (código 23505), para traduzir em mensagem de negócio.
 *
 * @param erro - Valor capturado.
 *
 * @returns O nome da restrição, ou `undefined` quando o erro é outro.
 */
export function restricaoUnicaViolada(erro: unknown): string | undefined {
	const postgres = erroPostgres(erro);
	return postgres?.code === "23505" && typeof postgres.constraint === "string" ?
			postgres.constraint
		:	undefined;
}
