// Participantes do contrato e o cadastro de contatos: acesso, contatos novos, dados ausentes
// completados e vínculo de cônjuge. O contrato guarda sua própria cópia dos dados.
import type { AgreementData, AgreementParty } from "@crm/shared";
import type { Executor, Usuario } from "../tipos";
import { filtro, parametrosFiltro } from "./acessoContatos";
import { podeVer } from "./acessoImoveis";
import { validarExtras } from "./cadastroContato";
import { ErroContrato } from "./validacaoContrato";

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
 * @param d - Dados da versão.
 *
 * @returns Os participantes e cônjuges.
 */
function pessoas(d: AgreementData): { contato_id: string | null }[] {
	const grupos: { contato_id: string | null; conjuge?: { contato_id: string | null } | null }[] = [
		...d.locadores,
		...d.locatarios,
		...(d.administracao?.locadores.map((p) => p.pessoa) ?? []),
		...("fiadores" in d ? d.fiadores : []),
	];
	return grupos.flatMap((p) => (p.conjuge ? [p, p.conjuge] : [p]));
}

/**
 * Recusa o contrato quando o usuário não acessa o imóvel ou algum contato citado.
 *
 * @param db - Conexão ou transação.
 * @param usuario - Usuário autenticado.
 * @param d - Dados da versão.
 */
export async function conferirAcesso(db: Executor, usuario: Usuario, d: AgreementData) {
	const imovel = (
		await db.query<{ criado_por: string | null; visivel_corretores: boolean }>(
			"SELECT criado_por,visivel_corretores FROM imoveis WHERE id=$1",
			[d.imovel_id],
		)
	).rows[0];
	if (!imovel || !podeVer(usuario, imovel)) throw new ErroContrato("Imóvel sem acesso.", 404);
	const ids = [...new Set(pessoas(d).flatMap((p) => (p.contato_id ? [p.contato_id] : [])))];
	if (!ids.length) return;
	const r = await db.query(
		`SELECT c.id FROM contatos c WHERE c.id=ANY($1::uuid[]) AND ${filtro(usuario, "c", "$2")}`,
		[ids, ...parametrosFiltro(usuario)],
	);
	if (r.rowCount !== ids.length) throw new ErroContrato("Participante sem acesso.", 404);
}

/**
 * Sincroniza os participantes de um contrato gerado com os contatos: cria os que não existem,
 * completa só os dados vazios (o que já está no contato é preservado), registra no histórico e
 * grava o vínculo de cônjuge. Altera `d` com os ids criados e os contatos do cadastro.
 *
 * @param db - Transação em curso.
 * @param usuario - Usuário autenticado.
 * @param d - Dados da versão.
 */
export async function sincronizarContatos(db: Executor, usuario: Usuario, d: AgreementData) {
	if (d.externo && !("garantia" in d)) return;
	const titulares = [
		...d.locadores,
		...d.locatarios,
		...(d.modalidade === "locacao" ? d.fiadores : []),
	];
	const todas = titulares.flatMap((p): Omit<AgreementParty, "conjuge">[] =>
		p.conjuge ? [p, p.conjuge] : [p],
	);
	const ids = [...new Set(todas.flatMap((p) => (p.contato_id ? [p.contato_id] : [])))].sort();
	if (ids.length)
		await db.query("SELECT id FROM contatos WHERE id=ANY($1::uuid[]) ORDER BY id FOR UPDATE", [
			ids,
		]);
	for (const p of todas) {
		if (!p.nome.trim()) continue;
		let c: ContatoCadastro | undefined;
		if (p.contato_id) {
			c = (
				await db.query<ContatoCadastro>(
					`SELECT c.* FROM contatos c WHERE c.id=$1 AND ${filtro(usuario, "c", "$2")}`,
					[p.contato_id, ...parametrosFiltro(usuario)],
				)
			).rows[0];
			if (!c) throw new ErroContrato("Contato sem acesso para atualizar.", 404);
		} else {
			c = (
				await db.query<ContatoCadastro>(
					"INSERT INTO contatos(nome,tipo_pessoa,criado_por,privado) VALUES($1,$2,$3,true) RETURNING *",
					[p.nome, p.tipo_pessoa, usuario.id],
				)
			).rows[0];
			if (!c) throw new Error("Contato não criado.");
			p.contato_id = c.id;
		}
		const campos: Record<string, unknown> = {};
		for (const k of COMPLETAVEIS) {
			const atual = c[k];
			if ((typeof atual !== "string" || !atual.trim()) && p[k].trim()) campos[k] = p[k].trim();
		}
		if (!c.telefone && p.telefone) {
			const telefones = validarExtras({ telefones: [{ numero: p.telefone }] });
			if (!telefones.ok)
				throw new ErroContrato(`Revise o telefone de ${p.nome} antes de completar o contato.`);
			Object.assign(campos, telefones.dados);
		}
		if ((!c.sexo || c.sexo === "nao_informado") && p.tratamento) campos.sexo = p.tratamento;
		if (
			(typeof campos.email === "string" && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(campos.email)) ||
			(typeof campos.cpf === "string" && !/^\d{11}$/.test(campos.cpf.replace(/\D/g, ""))) ||
			(typeof campos.cnpj === "string" &&
				!/^[A-Z0-9]{14}$/i.test(campos.cnpj.replace(/[^a-z0-9]/gi, ""))) ||
			(typeof campos.rg === "string" && campos.rg.length > 30)
		)
			throw new ErroContrato(
				`Revise e-mail, CPF, CNPJ ou RG de ${p.nome} antes de completar o contato.`,
			);
		p.telefone ||= c.telefone ?? "";
		p.email ||= c.email ?? "";
		const chaves = Object.keys(campos);
		if (!chaves.length) continue;
		await db.query(
			`UPDATE contatos SET ${chaves.map((k, i) => `${k}=$${String(i + 1)}`).join(",")} WHERE id=$${String(chaves.length + 1)}`,
			[...Object.values(campos), c.id],
		);
		await db.query("INSERT INTO contato_historico(contato_id,texto,criado_por) VALUES($1,$2,$3)", [
			c.id,
			`Dados ausentes completados no contrato: ${chaves.filter((k) => k !== "telefones").join(", ")}`,
			usuario.id,
		]);
	}
	for (const p of titulares) {
		const conjuge = p.conjuge?.contato_id;
		if (!conjuge || !p.contato_id) continue;
		if (p.contato_id === conjuge)
			throw new ErroContrato("Uma pessoa não pode ser seu próprio cônjuge.", 409);
		const ja = (
			await db.query<{ parceiro_id: string }>(
				"SELECT parceiro_id FROM contato_conjuges WHERE contato_id=$1",
				[p.contato_id],
			)
		).rows[0];
		if (ja && ja.parceiro_id !== conjuge)
			throw new ErroContrato("O contato já possui outro cônjuge.", 409);
		if (ja) continue;
		await db.query(
			"INSERT INTO contato_relacoes(origem,destino,tipo) VALUES($1,$2,'conjuge') ON CONFLICT DO NOTHING",
			[p.contato_id, conjuge],
		);
		for (const id of [p.contato_id, conjuge])
			await db.query(
				"INSERT INTO contato_historico(contato_id,texto,criado_por) VALUES($1,$2,$3)",
				[id, "Vínculo de cônjuge adicionado pelo contrato", usuario.id],
			);
	}
}

/** A registered spouse participates beside the seller, never as a separate share. */
export async function conferirCasaisVendedores(db: Executor, d: AgreementData) {
	if (d.modalidade !== "venda") return;
	const ids = d.locadores.flatMap((p) => (p.contato_id ? [p.contato_id] : [])).sort();
	if (!ids.length) return;
	await db.query("SELECT id FROM contatos WHERE id=ANY($1::uuid[]) ORDER BY id FOR UPDATE", [ids]);
	const r = await db.query(
		"SELECT contato_id FROM contato_conjuges WHERE contato_id=ANY($1::uuid[]) AND parceiro_id=ANY($1::uuid[])",
		[ids],
	);
	if (r.rowCount)
		throw new ErroContrato(
			"Selecione apenas um integrante de cada casal como vendedor. O cônjuge participa junto, na mesma participação.",
			400,
			{ locadores: "Casal repetido entre os vendedores." },
		);
}
