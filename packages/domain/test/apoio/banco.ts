// Banco descartável para testar as operações do domínio pela própria interface, sem HTTP: cada
// arquivo de teste cria o seu, com as migrações aplicadas, e o apaga ao terminar.
import { afterAll, beforeAll } from "vitest";

import { criarBancoDescartavel, opcoesPool } from "@crm/database";
import { faker } from "@crm/testing";

import pool from "../../src/comum/pool";

import type { BancoDescartavel } from "@crm/database";
import type { Perfil } from "@crm/shared";

import type { Usuario } from "../../src/comum/tipos";

/**
 * Cria um banco descartável antes dos testes do arquivo, aponta o pool do domínio para ele e o
 * apaga no fim. O pool só abre conexões no primeiro uso, então trocar as opções antes basta.
 */
export function usarBancoDescartavel(): void {
	let banco: BancoDescartavel | undefined;
	beforeAll(async () => {
		banco = await criarBancoDescartavel(process.env);
		Object.assign(pool.options, opcoesPool(process.env, banco.nome));
	});
	afterAll(async () => {
		await pool.end();
		await banco?.apagar();
	});
}

/**
 * Conta de teste gravada direto no banco: criar usuários pelo domínio já exige um administrador.
 *
 * @param perfil - Perfil da conta.
 *
 * @returns O usuário como as operações o recebem.
 */
export async function novoUsuario(perfil: Perfil): Promise<Usuario> {
	const nome = faker.person.fullName();
	const email = `${perfil}-${faker.string.alphanumeric(12).toLowerCase()}@teste.example`;
	const {
		rows: [linha],
	} = await pool.query<{ id: string }>(
		"INSERT INTO usuarios (nome, email, senha_hash, perfil) VALUES ($1, $2, 'x', $3) RETURNING id",
		[nome, email, perfil],
	);
	if (!linha) throw new Error("O usuário de teste não foi gravado.");
	return { id: linha.id, nome, email, perfil };
}
