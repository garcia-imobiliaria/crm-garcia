// Contrato gravado pelas operações do domínio, para os testes sobre banco descartável.
import { cpf } from "@crm/testing";

import * as contratos from "../../src/contratos/servico";

import { locacao, pessoa } from "./contratos";

import type { Usuario } from "../../src/comum/tipos";

/**
 * Grava uma locação com caução sobre o imóvel. As partes têm CPF novo, para não colidirem com os
 * contatos de outros contratos do mesmo banco.
 *
 * @param usuario - Quem grava (equipe).
 * @param imovelId - Imóvel do contrato.
 *
 * @returns O contrato gravado.
 */
export async function novoContrato(usuario: Usuario, imovelId: string) {
	const configuracao = await contratos.lerConfiguracao(usuario);
	if (!configuracao)
		throw new Error("O banco de teste não tem a configuração padrão de contratos.");
	return contratos.salvarContrato(usuario, {
		...locacao("caucao"),
		imovel_id: imovelId,
		locadores: [pessoa("Locadora Teste", cpf())],
		locatarios: [pessoa("Locatária Teste", cpf())],
		configuracao_versao: configuracao.versao,
	});
}
