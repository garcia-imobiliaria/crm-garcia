// Participantes do contrato e o cadastro de contatos: acesso, contatos novos, dados ausentes
// completados e vínculo de cônjuge. O contrato guarda sua própria cópia dos dados.
import { cnpjValido, cpfValido, telefoneValido } from "@crm/shared";

import { podeVer } from "../acesso/acessoImoveis";
import { restricaoUnicaViolada } from "../comum/erros";
import { validarExtras } from "../contatos/cadastroContato";
import * as contatosRepositorio from "../contatos/repositorio";
import * as imoveisRepositorio from "../imoveis/repositorio";

import { ErroContrato } from "./validacaoContrato";

import type { Banco } from "@crm/database";
import type { AgreementData, AgreementParty } from "@crm/shared";

import type { Usuario } from "../comum/tipos";
import type { CamposContato, ContatoGravado } from "../contatos/repositorio";

/** Campos de texto que o contrato completa quando estão vazios no contato. */
const COMPLETAVEIS = [
	"email",
	"orgao_expedidor",
	"nacionalidade",
	"estado_civil",
	"profissao",
	"cpf",
	"cnpj",
	"rg",
] as const;

/** Nome de cada identificador único do contato, como aparece na mensagem. */
const IDENTIFICADORES: Record<string, string> = {
	telefone: "O telefone",
	email: "O e-mail",
	cpf: "O CPF",
	cnpj: "O CNPJ",
	rg: "O RG",
};

/**
 * Se o dado do contrato pode completar o contato. Um contrato antigo ainda pode trazer CPF ou CNPJ
 * errado: ele fica no contrato, e o contato continua vazio.
 *
 * @param campo - Campo a completar.
 * @param valor - Valor no contrato.
 *
 * @returns Falso para vazio e para documento que não passa na conferência.
 */
function completa(campo: (typeof COMPLETAVEIS)[number], valor: string): boolean {
	if (campo === "cpf") return cpfValido(valor);
	if (campo === "cnpj") return cnpjValido(valor);
	return !!valor.trim();
}

/**
 * Traduz o identificador repetido ao completar um contato numa mensagem com o nome da pessoa.
 *
 * @param erro - Erro capturado ao gravar o contato.
 * @param nome - Nome da pessoa no contrato.
 *
 * @returns O erro de contrato, ou o erro original quando é outro.
 */
function identidadeDeOutro(erro: unknown, nome: string): unknown {
	const campo = restricaoUnicaViolada(erro)?.replace("contatos_duplicado_", "");
	const rotulo = campo ? IDENTIFICADORES[campo] : undefined;
	if (!rotulo) return erro;
	return new ErroContrato(
		`${rotulo} de ${nome} já pertence a outro contato. Selecione esse contato no contrato.`,
		409,
		{ cause: erro },
	);
}

/**
 * Pessoas de um contrato, com os cônjuges.
 *
 * @param dados - Dados da versão.
 *
 * @returns Os participantes e cônjuges.
 */
function pessoas(dados: AgreementData): { contato_id: string | null }[] {
	const grupos: { contato_id: string | null; conjuge?: { contato_id: string | null } | null }[] = [
		...dados.locadores,
		...dados.locatarios,
		...(dados.administracao?.locadores.map((locador) => locador.pessoa) ?? []),
		...("fiadores" in dados ? dados.fiadores : []),
	];
	return grupos.flatMap((pessoa) => (pessoa.conjuge ? [pessoa, pessoa.conjuge] : [pessoa]));
}

/**
 * Recusa o contrato quando o usuário não acessa o imóvel ou algum contato citado.
 *
 * @param banco - Conexão ou transação.
 * @param usuario - Usuário autenticado.
 * @param dados - Dados da versão.
 */
export async function conferirAcesso(banco: Banco, usuario: Usuario, dados: AgreementData) {
	const imovel = await imoveisRepositorio.buscarImovel(banco, dados.imovel_id);
	if (!imovel || !podeVer(usuario, imovel)) throw new ErroContrato("Imóvel sem acesso.", 404);
	const ids = [
		...new Set(pessoas(dados).flatMap((pessoa) => (pessoa.contato_id ? [pessoa.contato_id] : []))),
	];
	const visiveis = await imoveisRepositorio.contatosVisiveisEntre(banco, ids, usuario);
	if (visiveis.length !== ids.length) throw new ErroContrato("Participante sem acesso.", 404);
}

/**
 * Sincroniza os participantes de um contrato gerado com os contatos: cria os que não existem,
 * completa só os dados vazios (o que já está no contato é preservado), registra no histórico e
 * grava o vínculo de cônjuge. Altera `d` com os ids criados e os contatos do cadastro.
 *
 * @param banco - Transação em curso.
 * @param usuario - Usuário autenticado.
 * @param dados - Dados da versão.
 */
export async function sincronizarContatos(banco: Banco, usuario: Usuario, dados: AgreementData) {
	if (dados.externo && !("garantia" in dados)) return;
	const titulares = [
		...dados.locadores,
		...dados.locatarios,
		...(dados.modalidade === "locacao" ? dados.fiadores : []),
	];
	const todas = titulares.flatMap((titular): Omit<AgreementParty, "conjuge">[] =>
		titular.conjuge ? [titular, titular.conjuge] : [titular],
	);
	const ids = [
		...new Set(todas.flatMap((pessoa) => (pessoa.contato_id ? [pessoa.contato_id] : []))),
	].sort();
	await contatosRepositorio.travarContatos(banco, ids);
	for (const pessoa of todas) {
		if (!pessoa.nome.trim()) continue;
		let contato: ContatoGravado | undefined;
		if (pessoa.contato_id) {
			contato = await contatosRepositorio.buscarAcessivel(banco, usuario, pessoa.contato_id);
			if (!contato) throw new ErroContrato("Contato sem acesso para atualizar.", 404);
		} else {
			contato = await contatosRepositorio.inserirContato(
				banco,
				{ nome: pessoa.nome, tipo_pessoa: pessoa.tipo_pessoa, privado: true },
				usuario.id,
			);
			pessoa.contato_id = contato.id;
		}
		const campos: CamposContato = {};
		for (const campo of COMPLETAVEIS) {
			const atual = contato[campo];
			if ((typeof atual !== "string" || !atual.trim()) && completa(campo, pessoa[campo]))
				campos[campo] = pessoa[campo].trim();
		}
		if (!contato.telefone && telefoneValido(pessoa.telefone)) {
			const telefones = validarExtras({ telefones: [{ numero: pessoa.telefone }] });
			if (!telefones.ok)
				throw new ErroContrato(`Revise o telefone de ${pessoa.nome} antes de completar o contato.`);
			Object.assign(campos, telefones.dados);
		}
		if ((!contato.sexo || contato.sexo === "nao_informado") && pessoa.tratamento)
			campos.sexo = pessoa.tratamento;
		if (
			(typeof campos.email === "string" && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(campos.email)) ||
			(typeof campos.rg === "string" && campos.rg.length > 30)
		)
			throw new ErroContrato(`Revise e-mail ou RG de ${pessoa.nome} antes de completar o contato.`);
		pessoa.telefone ||= contato.telefone ?? "";
		pessoa.email ||= contato.email ?? "";
		const chaves = Object.keys(campos);
		if (!chaves.length) continue;
		try {
			await contatosRepositorio.atualizarContato(banco, contato.id, campos);
		} catch (erro) {
			throw identidadeDeOutro(erro, pessoa.nome);
		}
		await contatosRepositorio.anotarHistorico(
			banco,
			[contato.id],
			`Dados ausentes completados no contrato: ${chaves.filter((chave) => chave !== "telefones").join(", ")}`,
			usuario.id,
		);
	}
	for (const titular of titulares) {
		const conjuge = titular.conjuge?.contato_id;
		if (!conjuge || !titular.contato_id) continue;
		if (titular.contato_id === conjuge)
			throw new ErroContrato("Uma pessoa não pode ser seu próprio cônjuge.", 409);
		const parceiroAtual = await contatosRepositorio.conjugeDe(banco, titular.contato_id);
		if (parceiroAtual && parceiroAtual !== conjuge)
			throw new ErroContrato("O contato já possui outro cônjuge.", 409);
		if (parceiroAtual) continue;
		await contatosRepositorio.alterarRelacao(
			banco,
			{ origem: titular.contato_id, destino: conjuge, tipo: "conjuge" },
			false,
		);
		await contatosRepositorio.anotarHistorico(
			banco,
			[titular.contato_id, conjuge],
			"Vínculo de cônjuge adicionado pelo contrato",
			usuario.id,
		);
	}
}

/**
 * Um cônjuge cadastrado participa junto do vendedor, nunca como outra participação.
 *
 * @param banco - Transação em curso.
 * @param dados - Dados da versão.
 */
export async function conferirCasaisVendedores(banco: Banco, dados: AgreementData) {
	if (dados.modalidade !== "venda") return;
	const ids = dados.locadores.flatMap((pessoa) => (pessoa.contato_id ? [pessoa.contato_id] : []));
	if (!ids.length) return;
	await contatosRepositorio.travarContatos(banco, ids);
	if (await contatosRepositorio.haCasalEntre(banco, ids))
		throw new ErroContrato(
			"Selecione apenas um integrante de cada casal como vendedor. O cônjuge participa junto, na mesma participação.",
			400,
			{ campos: { locadores: "Casal repetido entre os vendedores." } },
		);
}
