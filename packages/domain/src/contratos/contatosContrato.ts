// Participantes do contrato e o cadastro de contatos: acesso, contatos novos, dados ausentes
// completados e vínculo de cônjuge. O contrato guarda sua própria cópia dos dados.
import { filtro, parametrosFiltro } from "../acesso/acessoContatos";
import { podeVer } from "../acesso/acessoImoveis";
import { validarExtras } from "../contatos/cadastroContato";

import { ErroContrato } from "./validacaoContrato";

import type { AgreementData, AgreementParty } from "@crm/shared";

import type { Executor, Usuario } from "../comum/tipos";

/** Linha de contato com os campos que o contrato completa. */
interface ContatoCadastro {
	id: string;
	telefone: string | null;
	email: string | null;
	sexo: string | null;
	[campo: string]: unknown;
}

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
 * @param db - Conexão ou transação.
 * @param usuario - Usuário autenticado.
 * @param dados - Dados da versão.
 */
export async function conferirAcesso(db: Executor, usuario: Usuario, dados: AgreementData) {
	const imovel = (
		await db.query<{ criado_por: string | null; visivel_corretores: boolean }>(
			"SELECT criado_por,visivel_corretores FROM imoveis WHERE id=$1",
			[dados.imovel_id],
		)
	).rows[0];
	if (!imovel || !podeVer(usuario, imovel)) throw new ErroContrato("Imóvel sem acesso.", 404);
	const ids = [
		...new Set(pessoas(dados).flatMap((pessoa) => (pessoa.contato_id ? [pessoa.contato_id] : []))),
	];
	if (!ids.length) return;
	const resultado = await db.query(
		`SELECT c.id FROM contatos c WHERE c.id=ANY($1::uuid[]) AND ${filtro(usuario, "c", "$2")}`,
		[ids, ...parametrosFiltro(usuario)],
	);
	if (resultado.rowCount !== ids.length) throw new ErroContrato("Participante sem acesso.", 404);
}

/**
 * Sincroniza os participantes de um contrato gerado com os contatos: cria os que não existem,
 * completa só os dados vazios (o que já está no contato é preservado), registra no histórico e
 * grava o vínculo de cônjuge. Altera `d` com os ids criados e os contatos do cadastro.
 *
 * @param db - Transação em curso.
 * @param usuario - Usuário autenticado.
 * @param dados - Dados da versão.
 */
export async function sincronizarContatos(db: Executor, usuario: Usuario, dados: AgreementData) {
	if (dados.externo) return;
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
	if (ids.length)
		await db.query("SELECT id FROM contatos WHERE id=ANY($1::uuid[]) ORDER BY id FOR UPDATE", [
			ids,
		]);
	for (const pessoa of todas) {
		if (!pessoa.nome.trim()) continue;
		let contato: ContatoCadastro | undefined;
		if (pessoa.contato_id) {
			contato = (
				await db.query<ContatoCadastro>(
					`SELECT c.* FROM contatos c WHERE c.id=$1 AND ${filtro(usuario, "c", "$2")}`,
					[pessoa.contato_id, ...parametrosFiltro(usuario)],
				)
			).rows[0];
			if (!contato) throw new ErroContrato("Contato sem acesso para atualizar.", 404);
		} else {
			contato = (
				await db.query<ContatoCadastro>(
					"INSERT INTO contatos(nome,tipo_pessoa,criado_por,privado) VALUES($1,$2,$3,true) RETURNING *",
					[pessoa.nome, pessoa.tipo_pessoa, usuario.id],
				)
			).rows[0];
			if (!contato) throw new Error("Contato não criado.");
			pessoa.contato_id = contato.id;
		}
		const campos: Record<string, unknown> = {};
		for (const campo of COMPLETAVEIS) {
			const atual = contato[campo];
			if ((typeof atual !== "string" || !atual.trim()) && pessoa[campo].trim())
				campos[campo] = pessoa[campo].trim();
		}
		if (!contato.telefone && pessoa.telefone) {
			const telefones = validarExtras({ telefones: [{ numero: pessoa.telefone }] });
			if (!telefones.ok)
				throw new ErroContrato(`Revise o telefone de ${pessoa.nome} antes de completar o contato.`);
			Object.assign(campos, telefones.dados);
		}
		if ((!contato.sexo || contato.sexo === "nao_informado") && pessoa.tratamento)
			campos.sexo = pessoa.tratamento;
		if (
			(typeof campos.email === "string" && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(campos.email)) ||
			(typeof campos.cpf === "string" && !/^\d{11}$/.test(campos.cpf.replaceAll(/\D/g, ""))) ||
			(typeof campos.cnpj === "string" &&
				!/^[A-Z0-9]{14}$/i.test(campos.cnpj.replaceAll(/[^a-z0-9]/gi, ""))) ||
			(typeof campos.rg === "string" && campos.rg.length > 30)
		)
			throw new ErroContrato(
				`Revise e-mail, CPF, CNPJ ou RG de ${pessoa.nome} antes de completar o contato.`,
			);
		pessoa.telefone ||= contato.telefone ?? "";
		pessoa.email ||= contato.email ?? "";
		const chaves = Object.keys(campos);
		if (!chaves.length) continue;
		await db.query(
			`UPDATE contatos SET ${chaves.map((chave, posicao) => `${chave}=$${String(posicao + 1)}`).join(",")} WHERE id=$${String(chaves.length + 1)}`,
			[...Object.values(campos), contato.id],
		);
		await db.query("INSERT INTO contato_historico(contato_id,texto,criado_por) VALUES($1,$2,$3)", [
			contato.id,
			`Dados ausentes completados no contrato: ${chaves.filter((chave) => chave !== "telefones").join(", ")}`,
			usuario.id,
		]);
	}
	for (const titular of titulares) {
		const conjuge = titular.conjuge?.contato_id;
		if (!conjuge || !titular.contato_id) continue;
		if (titular.contato_id === conjuge)
			throw new ErroContrato("Uma pessoa não pode ser seu próprio cônjuge.", 409);
		const vinculoAtual = (
			await db.query<{ parceiro_id: string }>(
				"SELECT parceiro_id FROM contato_conjuges WHERE contato_id=$1",
				[titular.contato_id],
			)
		).rows[0];
		if (vinculoAtual && vinculoAtual.parceiro_id !== conjuge)
			throw new ErroContrato("O contato já possui outro cônjuge.", 409);
		if (vinculoAtual) continue;
		await db.query(
			"INSERT INTO contato_relacoes(origem,destino,tipo) VALUES($1,$2,'conjuge') ON CONFLICT DO NOTHING",
			[titular.contato_id, conjuge],
		);
		for (const id of [titular.contato_id, conjuge])
			await db.query(
				"INSERT INTO contato_historico(contato_id,texto,criado_por) VALUES($1,$2,$3)",
				[id, "Vínculo de cônjuge adicionado pelo contrato", usuario.id],
			);
	}
}
