/** Detalhes opcionais de um erro de domínio. */
export interface DetalhesErro {
	/** Mensagem por campo do formulário. */
	campos?: Record<string, string>;

	/** Uma mensagem por problema encontrado, quando o formulário as lista. */
	erros?: string[];

	/** Contato que já tem o identificador recusado; só para quem pode vê-lo. */
	contatoExistente?: { id: string; nome: string };

	/** Contrato que já ocupa o imóvel; só para quem pode vê-lo. */
	contratoExistente?: { id: string; titulo: string };

	/** Erro original. */
	cause?: unknown;
}

/**
 * Erro de regra de negócio, com o status HTTP que a camada de transporte deve responder e, quando
 * houver, as mensagens por campo ou a lista de problemas. A mensagem é para a pessoa, em pt-BR.
 */
export class ErroDominio extends Error {
	/** Mensagem por campo do formulário. */
	readonly campos?: Record<string, string>;

	/** Uma mensagem por problema encontrado. */
	readonly erros?: string[];

	/** Contato que já tem o identificador recusado. */
	readonly contatoExistente?: { id: string; nome: string };

	/** Contrato que já ocupa o imóvel. */
	readonly contratoExistente?: { id: string; titulo: string };

	/**
	 * @param message - Mensagem para a pessoa.
	 * @param status - Status HTTP da resposta.
	 * @param detalhes - Campos, lista de problemas e causa, quando houver.
	 */
	constructor(
		message: string,
		readonly status = 400,
		detalhes: DetalhesErro = {},
	) {
		super(message, { cause: detalhes.cause });
		this.campos = detalhes.campos;
		this.erros = detalhes.erros;
		this.contatoExistente = detalhes.contatoExistente;
		this.contratoExistente = detalhes.contratoExistente;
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
