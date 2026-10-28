import type { PoolConfig } from "pg";

/** Variáveis de ambiente lidas para conectar ao PostgreSQL. */
export type AmbienteBanco = Readonly<Partial<Record<string, string>>>;

/** TLS verificado para bancos gerenciados; `false` no PostgreSQL local. */
type Tls = false | { rejectUnauthorized: true; ca?: string };

/** Conexão por URL única (`DATABASE_URL`) ou por partes (`DB_*`). */
export type ConfiguracaoConexao =
	| { url: string }
	| { host: string; port: number; user: string; password: string; database: string; ssl: Tls };

/**
 * Lê a conexão do ambiente, no formato que o `drizzle-kit` aceita.
 *
 * @param env - Variáveis de ambiente.
 * @param banco - Outro nome de banco, como o banco descartável de cada execução de testes.
 *
 * @returns A URL, quando `DATABASE_URL` existe, ou as partes com valores do PostgreSQL local.
 */
export function configuracaoConexao(env: AmbienteBanco, banco?: string): ConfiguracaoConexao {
	if (env.DATABASE_URL) {
		if (!banco) return { url: env.DATABASE_URL };
		const url = new URL(env.DATABASE_URL);
		url.pathname = `/${banco}`;
		return { url: url.href };
	}
	return {
		host: env.DB_HOST || "localhost",
		port: Number(env.DB_PORT) || 5432,
		user: env.DB_USER || "postgres",
		password: env.DB_PASSWORD ?? "",
		database: banco ?? (env.DB_NAME || "crm_imobiliario"),
		ssl:
			env.DB_SSL === "true" ?
				{
					rejectUnauthorized: true,
					...(env.DB_SSL_CA ? { ca: env.DB_SSL_CA.replaceAll("\\n", "\n") } : {}),
				}
			:	false,
	};
}

/**
 * Opções do pool do `pg`: a conexão do ambiente mais os limites usados em toda a aplicação.
 *
 * @param env - Variáveis de ambiente.
 * @param banco - Outro nome de banco (testes).
 *
 * @returns As opções para `new Pool()`.
 */
export function opcoesPool(env: AmbienteBanco, banco?: string): PoolConfig {
	const conexao = configuracaoConexao(env, banco);
	return {
		...("url" in conexao ? { connectionString: conexao.url } : conexao),
		max: 10,
		idleTimeoutMillis: 30000,
		connectionTimeoutMillis: 5000,
		statement_timeout: 15000,
	};
}
