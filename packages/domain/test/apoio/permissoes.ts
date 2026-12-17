// Matriz de perfis das operações do domínio: cada perfil fora da lista é recusado antes de a
// operação ler a entrada ou o banco. Os perfis permitidos são cobertos pelos testes da pilha.
import { expect, test } from "vitest";

import { PERFIS } from "@crm/shared";

import { ErroPermissao } from "../../src/acesso/perfis";

import type { Perfil } from "@crm/shared";

import type { Usuario } from "../../src/comum/tipos";

/** Operação a conferir: os perfis que podem executá-la e como chamá-la. */
export interface OperacaoComPerfis {
	permitidos: readonly Perfil[];
	executar: (usuario: Usuario) => Promise<unknown>;
}

/**
 * Usuário de teste com o perfil pedido.
 *
 * @param perfil - Perfil do usuário.
 *
 * @returns O usuário.
 */
export function usuarioCom(perfil: Perfil): Usuario {
	return {
		id: "00000000-0000-4000-8000-0000000000aa",
		nome: "Teste",
		email: "teste@teste.example",
		perfil,
	};
}

/**
 * Declara um teste por operação e perfil recusado: a operação rejeita com `ErroPermissao`.
 *
 * @param operacoes - Operações por nome.
 */
export function testarPerfis(operacoes: Record<string, OperacaoComPerfis>): void {
	for (const [nome, operacao] of Object.entries(operacoes)) {
		const recusados = PERFIS.filter((perfil) => !operacao.permitidos.includes(perfil));
		test.each(recusados)(`${nome} recusa o perfil %s`, async (perfil) => {
			// Uma operação síncrona que devolve uma promessa recusa lançando; as duas formas contam.
			const chamada = async () => operacao.executar(usuarioCom(perfil));
			await expect(chamada()).rejects.toBeInstanceOf(ErroPermissao);
		});
	}
}
