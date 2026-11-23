import { randomBytes } from "node:crypto";

import { Pool } from "pg";

import { opcoesPool } from "./conexao";
import { migrar } from "./migrar";

import type { AmbienteBanco } from "./conexao";

const NOME_DESCARTAVEL = /^crm_teste_[a-f0-9]{16}$/;

/**
 * Nome novo para um banco de testes.
 *
 * @returns `crm_teste_` seguido de 16 dígitos hexadecimais aleatórios.
 */
export function nomeBancoDescartavel(): string {
	return `crm_teste_${randomBytes(8).toString("hex")}`;
}

/**
 * Recusa qualquer nome que não seja de um banco descartável, antes de criar ou apagar.
 *
 * @param nome - Nome do banco.
 */
export function validarNomeDescartavel(nome: string): void {
	if (!NOME_DESCARTAVEL.test(nome))
		throw new Error(`"${nome}" não é um banco descartável de teste.`);
}

/** Banco criado para uma execução de testes. */
export interface BancoDescartavel {
	/** Nome do banco, para `opcoesPool(env, nome)`. */
	nome: string;

	/** Apaga o banco, encerrando conexões que ainda estejam abertas. */
	apagar: () => Promise<void>;
}

/**
 * Cria um banco vazio no mesmo servidor do ambiente e aplica as migrações. Cada execução de testes
 * tem o seu: as migrações do Drizzle usam o schema `public` e um registro próprio, que não podem
 * ser isolados por `search_path`.
 *
 * @param env - Variáveis de ambiente com a conexão do servidor.
 *
 * @returns O banco pronto e como apagá-lo.
 */
export async function criarBancoDescartavel(env: AmbienteBanco): Promise<BancoDescartavel> {
	const nome = nomeBancoDescartavel();
	validarNomeDescartavel(nome);
	const servidor = new Pool({ ...opcoesPool(env), max: 1 });
	await servidor.query(`CREATE DATABASE ${nome}`);
	const banco = new Pool({ ...opcoesPool(env, nome), max: 1 });
	try {
		await migrar(banco);
	} finally {
		await banco.end();
	}
	return {
		nome,
		apagar: async () => {
			try {
				validarNomeDescartavel(nome);
				await servidor.query(`DROP DATABASE IF EXISTS ${nome} WITH (FORCE)`);
			} finally {
				await servidor.end();
			}
		},
	};
}
