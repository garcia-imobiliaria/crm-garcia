// Consultas dos contatos: ficha, busca, histórico, vínculos com imóveis, vínculos pessoais e
// cônjuge. A regra de acesso vem de `contatoVisivel`.
import {
	and,
	asc,
	count,
	desc,
	eq,
	exists,
	gte,
	ilike,
	inArray,
	isNotNull,
	like,
	lte,
	ne,
	or,
	sql,
} from "drizzle-orm";

import { schema } from "@crm/database";

import { contatoVisivel } from "../acesso/acessoContatos";
import { colunaSemAcento, semAcento } from "../comum/acentos";

import type { SQL } from "drizzle-orm";

import type { Banco } from "@crm/database";

import type { Usuario } from "../comum/tipos";

const {
	contato_conjuges,
	contato_documentos,
	contato_fotos,
	contato_historico,
	contato_imoveis,
	contato_relacoes,
	contatos,
	imoveis,
	usuarios,
} = schema;

/** Contato como a tabela o guarda; colunas novas entram pelo esquema. */
export type ContatoGravado = typeof contatos.$inferSelect;

/** Colunas que o formulário de contato grava. */
export type CamposContato = Partial<
	Omit<typeof contatos.$inferInsert, "id" | "criado_por" | "criado_em" | "atualizado_em">
>;

// As subconsultas abaixo citam `contatos.id` e `imoveis.id` por extenso: no SELECT de uma tabela
// só, o Drizzle escreve a coluna sem a tabela, e `id` passaria a ser o da tabela da subconsulta.

/** Papéis efetivos: `lead` gravado e os que vêm de vínculos com imóveis. */
const papeisEfetivos = sql<string[]>`ARRAY(SELECT DISTINCT papel FROM (
 SELECT 'lead' papel WHERE 'lead' = ANY(contatos.papeis)
 UNION ALL SELECT 'proprietario' WHERE EXISTS(SELECT 1 FROM imovel_proprietarios ip WHERE ip.contato_id = contatos.id)
 UNION ALL SELECT 'captador' WHERE EXISTS(SELECT 1 FROM imoveis i WHERE i.dados_complementares->>'captador_contato_id' = contatos.id::text)
 UNION ALL SELECT 'corretor' WHERE EXISTS(SELECT 1 FROM imoveis i WHERE i.dados_complementares->'corretores' ? contatos.id::text)
 UNION ALL SELECT ci.papel FROM contato_imoveis ci WHERE ci.contato_id = contatos.id) p ORDER BY papel)`;

/** Campos de identidade que coincidem com os de outro contato (`contato_chave` normaliza). */
const conflitos = sql<
	string[]
>`ARRAY(SELECT k FROM unnest(ARRAY['telefone','email','cpf','cnpj','rg']) k
 WHERE contato_chave(k, to_jsonb(${contatos})->>k) IS NOT NULL
 AND EXISTS(SELECT 1 FROM contatos outro WHERE outro.id <> contatos.id
 AND contato_chave(k, to_jsonb(outro)->>k) = contato_chave(k, to_jsonb(${contatos})->>k)))`;

/**
 * Contato que o usuário pode ver, com todas as colunas.
 *
 * @param banco - Conexão ou transação.
 * @param usuario - Usuário autenticado.
 * @param id - Id do contato.
 *
 * @returns O contato, ou `undefined`.
 */
export async function buscarAcessivel(banco: Banco, usuario: Usuario, id: string) {
	const [contato] = await banco
		.select()
		.from(contatos)
		.where(and(eq(contatos.id, id), contatoVisivel(usuario)));
	return contato;
}

/**
 * Contatos que têm um dos valores no identificador, comparados como as chaves do banco comparam.
 * Não filtra o acesso: quem chama confere cada um com `buscarAcessivel`.
 *
 * @param banco - Conexão.
 * @param identificador - Campo repetido.
 * @param valores - Valores que se tentou gravar.
 *
 * @returns Os ids, sem repetição.
 */
export async function donosDoIdentificador(
	banco: Banco,
	identificador: "telefone" | "email" | "cpf" | "cnpj" | "rg",
	valores: string[],
) {
	const donos = new Set<string>();
	for (const valor of valores) {
		const chave = sql`contato_chave(${identificador}, ${valor})`;
		const linhas = await banco
			.select({ id: contatos.id })
			.from(contatos)
			.where(
				or(
					sql`${contatos.id} IN (SELECT contato_id FROM contato_chaves WHERE tipo = ${identificador} AND valor = ${chave})`,
					sql`contato_chave(${identificador}, ${contatos[identificador]}) = ${chave}`,
				),
			)
			.orderBy(asc(contatos.criado_em));
		for (const linha of linhas) donos.add(linha.id);
	}
	return [...donos];
}

/**
 * Contato pelo id, sem conferir o acesso: quem chama decide o que mostrar.
 *
 * @param banco - Conexão.
 * @param id - Id do contato.
 *
 * @returns O contato, ou `undefined`.
 */
export async function buscarContato(banco: Banco, id: string) {
	const [contato] = await banco.select().from(contatos).where(eq(contatos.id, id));
	return contato;
}

/** Filtros da lista de contatos, já validados. */
export interface FiltroContatos {
	busca: string;
	tipo: string;
	pagina: number;
}

/**
 * Condição da lista: acesso, busca por nome (com ou sem acento), e-mail, telefone ou CPF/CNPJ
 * (com ou sem pontuação), e o recorte escolhido.
 *
 * @param usuario - Usuário autenticado.
 * @param filtro - Filtros da lista.
 *
 * @returns A condição.
 */
function condicaoLista(usuario: Usuario, filtro: FiltroContatos): SQL | undefined {
	const termo = `%${filtro.busca}%`;
	// CPF e CNPJ são guardados como digitados: compara sem pontuação, dos dois lados.
	const documento = filtro.busca.replaceAll(/[.\-/\s]/g, "");
	const buscaDocumento = documento.length >= 3 && /^[A-Z0-9]+$/i.test(documento);
	const semPontuacao = (coluna: typeof contatos.cpf | typeof contatos.cnpj) =>
		sql`regexp_replace(coalesce(${coluna}, ''), '[^0-9A-Za-z]', '', 'g')`;
	return and(
		contatoVisivel(usuario),
		filtro.busca ?
			or(
				like(sql.raw(colunaSemAcento("contatos.nome")), `%${semAcento(filtro.busca)}%`),
				ilike(contatos.email, termo),
				ilike(contatos.telefone, termo),
				buscaDocumento ? ilike(semPontuacao(contatos.cpf), `%${documento}%`) : undefined,
				buscaDocumento ? ilike(semPontuacao(contatos.cnpj), `%${documento}%`) : undefined,
			)
		:	undefined,
		filtro.tipo === "recentes" ? gte(contatos.criado_em, sql`now() - interval '30 days'`)
		: filtro.tipo === "duplicados" ? sql`cardinality(${conflitos}) > 0`
		: filtro.tipo ? sql`${filtro.tipo} = ANY(${papeisEfetivos})`
		: undefined,
	);
}

/**
 * Uma página (50) da lista de contatos, por nome, e o total.
 *
 * @param banco - Conexão.
 * @param usuario - Usuário autenticado.
 * @param filtro - Filtros da lista.
 *
 * @returns As linhas e o total.
 */
export async function listarContatos(banco: Banco, usuario: Usuario, filtro: FiltroContatos) {
	const condicao = condicaoLista(usuario, filtro);
	const [contagem] = await banco.select({ total: count() }).from(contatos).where(condicao);
	const linhas = await banco
		.select({
			id: contatos.id,
			nome: contatos.nome,
			email: contatos.email,
			telefone: contatos.telefone,
			tipo_pessoa: contatos.tipo_pessoa,
			criado_em: contatos.criado_em,
			tem_foto: exists(
				banco
					.select({ um: sql`1` })
					.from(contato_fotos)
					.where(eq(contato_fotos.contato_id, contatos.id)),
			),
			possui_conjuge: exists(
				banco
					.select({ um: sql`1` })
					.from(contato_conjuges)
					.where(eq(contato_conjuges.contato_id, contatos.id)),
			),
			papeis: papeisEfetivos,
			conflitos,
		})
		.from(contatos)
		.where(condicao)
		.orderBy(sql`lower(${contatos.nome})`, contatos.id)
		.limit(50)
		.offset((filtro.pagina - 1) * 50);
	return { linhas, total: contagem?.total ?? 0 };
}

/**
 * Papéis efetivos e conflitos de identidade de um contato.
 *
 * @param banco - Conexão.
 * @param id - Id do contato.
 *
 * @returns Os dois campos calculados.
 */
export async function papeisEConflitos(banco: Banco, id: string) {
	const [meta] = await banco
		.select({ papeis_efetivos: papeisEfetivos, conflitos })
		.from(contatos)
		.where(eq(contatos.id, id));
	return meta;
}

/**
 * Imóveis ligados ao contato (proprietário, captador, corretor ou vínculo) e o papel em cada um.
 *
 * @param banco - Conexão.
 * @param id - Id do contato.
 *
 * @returns Os imóveis com quem os criou e se são visíveis aos corretores, para filtrar o acesso.
 */
export function imoveisDoContato(banco: Banco, id: string) {
	const papeis = sql<string[]>`ARRAY(SELECT DISTINCT papel FROM (
 SELECT 'proprietario' papel WHERE EXISTS(SELECT 1 FROM imovel_proprietarios ip WHERE ip.imovel_id = imoveis.id AND ip.contato_id = ${id})
 UNION ALL SELECT 'captador' WHERE imoveis.dados_complementares->>'captador_contato_id' = ${id}::text
 UNION ALL SELECT 'corretor' WHERE imoveis.dados_complementares->'corretores' ? ${id}::text
 UNION ALL SELECT ci.papel FROM contato_imoveis ci WHERE ci.imovel_id = imoveis.id AND ci.contato_id = ${id}) v ORDER BY papel)`;
	return banco
		.select({
			id: imoveis.id,
			titulo: imoveis.titulo,
			tipo_imovel: imoveis.tipo_imovel,
			codigo_referencia: imoveis.codigo_referencia,
			status: imoveis.status,
			bairro: imoveis.bairro,
			cidade: imoveis.cidade,
			criado_por: imoveis.criado_por,
			visivel_corretores: imoveis.visivel_corretores,
			papeis,
		})
		.from(imoveis)
		.where(
			or(
				sql`EXISTS(SELECT 1 FROM imovel_proprietarios ip WHERE ip.imovel_id = ${imoveis.id} AND ip.contato_id = ${id})`,
				sql`${imoveis.dados_complementares}->>'captador_contato_id' = ${id}::text`,
				sql`${imoveis.dados_complementares}->'corretores' ? ${id}::text`,
				sql`EXISTS(SELECT 1 FROM contato_imoveis ci WHERE ci.imovel_id = ${imoveis.id} AND ci.contato_id = ${id})`,
			),
		);
}

/**
 * Últimas 100 anotações do histórico do contato.
 *
 * @param banco - Conexão.
 * @param id - Id do contato.
 *
 * @returns As anotações, das mais recentes.
 */
export function historicoDoContato(banco: Banco, id: string) {
	return banco
		.select({
			// `bigserial`: o contrato e o `pg` cru usam texto; o Drizzle devolveria `bigint`.
			id: sql<string>`${contato_historico.id}::text`,
			campos: contato_historico.campos,
			texto: contato_historico.texto,
			criado_em: contato_historico.criado_em,
		})
		.from(contato_historico)
		.where(eq(contato_historico.contato_id, id))
		.orderBy(desc(contato_historico.criado_em), desc(contato_historico.id))
		.limit(100);
}

/**
 * Vínculos pessoais do contato com contatos que o usuário pode ver.
 *
 * @param banco - Conexão.
 * @param usuario - Usuário autenticado.
 * @param id - Id do contato.
 *
 * @returns Os vínculos, com o outro contato.
 */
export function relacoesDoContato(banco: Banco, usuario: Usuario, id: string) {
	return banco
		.select({
			id: contato_relacoes.id,
			tipo: contato_relacoes.tipo,
			origem: contato_relacoes.origem,
			destino: contato_relacoes.destino,
			contato_id: contatos.id,
			nome: contatos.nome,
			sexo: contatos.sexo,
		})
		.from(contato_relacoes)
		.innerJoin(
			contatos,
			eq(
				contatos.id,
				sql`CASE WHEN ${contato_relacoes.origem} = ${id} THEN ${contato_relacoes.destino} ELSE ${contato_relacoes.origem} END`,
			),
		)
		.where(
			and(
				or(eq(contato_relacoes.origem, id), eq(contato_relacoes.destino, id)),
				contatoVisivel(usuario),
			),
		)
		.orderBy(sql`lower(${contatos.nome})`, contato_relacoes.id);
}

/**
 * Se o contato tem foto.
 *
 * @param banco - Conexão.
 * @param id - Id do contato.
 *
 * @returns Verdadeiro quando há foto.
 */
export async function temFoto(banco: Banco, id: string) {
	const [foto] = await banco
		.select({ um: sql`1` })
		.from(contato_fotos)
		.where(eq(contato_fotos.contato_id, id));
	return foto !== undefined;
}

/**
 * Quantos dos ids são usuários que podem receber acesso a contatos.
 *
 * @param banco - Transação.
 * @param ids - Ids informados.
 *
 * @returns Quantos existem com perfil de equipe.
 */
export async function contarUsuariosDeEquipe(banco: Banco, ids: string[]) {
	const [contagem] = await banco
		.select({ total: count() })
		.from(usuarios)
		.where(
			and(
				inArray(usuarios.id, ids),
				isNotNull(usuarios.senha_hash),
				inArray(usuarios.perfil, ["administrador", "gerente", "corretor"]),
			),
		);
	return contagem?.total ?? 0;
}

/**
 * Cria o contato.
 *
 * @param banco - Transação.
 * @param campos - Colunas do formulário.
 * @param criadoPor - Quem criou.
 *
 * @returns O contato criado.
 */
export async function inserirContato(
	banco: Banco,
	campos: CamposContato & { nome: string; id?: string },
	criadoPor: string,
) {
	const [criado] = await banco
		.insert(contatos)
		.values({ ...campos, criado_por: criadoPor })
		.returning();
	if (!criado) throw new Error("Contato não gravado.");
	return criado;
}

/**
 * Altera as colunas informadas do contato.
 *
 * @param banco - Transação.
 * @param id - Id do contato.
 * @param campos - Colunas do formulário.
 *
 * @returns O contato atualizado.
 */
export async function atualizarContato(banco: Banco, id: string, campos: CamposContato) {
	const [atualizado] = await banco
		.update(contatos)
		.set(campos)
		.where(eq(contatos.id, id))
		.returning();
	if (!atualizado) throw new Error("Contato não gravado.");
	return atualizado;
}

/**
 * Anota no histórico de um ou mais contatos.
 *
 * @param banco - Conexão ou transação.
 * @param contatoIds - Contatos que recebem a anotação.
 * @param texto - Texto da anotação.
 * @param criadoPor - Quem anotou.
 */
export async function anotarHistorico(
	banco: Banco,
	contatoIds: string[],
	texto: string,
	criadoPor: string,
) {
	await banco
		.insert(contato_historico)
		.values(contatoIds.map((contato_id) => ({ contato_id, texto, criado_por: criadoPor })));
}

/**
 * Criador e código de um imóvel, para conferir o acesso ao vínculo.
 *
 * @param banco - Transação.
 * @param id - Id do imóvel.
 *
 * @returns O imóvel, ou `undefined`.
 */
export async function imovelParaVinculo(banco: Banco, id: string) {
	const [imovel] = await banco
		.select({ criado_por: imoveis.criado_por, codigo_referencia: imoveis.codigo_referencia })
		.from(imoveis)
		.where(eq(imoveis.id, id));
	return imovel;
}

/**
 * Inclui ou remove o vínculo do contato com o imóvel num papel.
 *
 * @param banco - Transação.
 * @param vinculo - Contato, imóvel e papel.
 * @param vinculo.contato_id - Id do contato.
 * @param vinculo.imovel_id - Id do imóvel.
 * @param vinculo.papel - Papel do contato no imóvel.
 * @param remover - Remove em vez de incluir.
 */
export async function alterarVinculoImovel(
	banco: Banco,
	vinculo: { contato_id: string; imovel_id: string; papel: string },
	remover: boolean,
) {
	if (remover)
		await banco
			.delete(contato_imoveis)
			.where(
				and(
					eq(contato_imoveis.contato_id, vinculo.contato_id),
					eq(contato_imoveis.imovel_id, vinculo.imovel_id),
					eq(contato_imoveis.papel, vinculo.papel),
				),
			);
	else await banco.insert(contato_imoveis).values(vinculo).onConflictDoNothing();
}

/**
 * Inclui ou remove um vínculo pessoal entre dois contatos (em qualquer direção, ao remover).
 *
 * @param banco - Transação.
 * @param relacao - Os dois contatos e o tipo.
 * @param relacao.origem - Contato que registra o vínculo.
 * @param relacao.destino - Outro contato.
 * @param relacao.tipo - Tipo do vínculo.
 * @param remover - Remove em vez de incluir.
 */
export async function alterarRelacao(
	banco: Banco,
	relacao: { origem: string; destino: string; tipo: string },
	remover: boolean,
) {
	const { origem, destino, tipo } = relacao;
	if (remover)
		await banco
			.delete(contato_relacoes)
			.where(
				and(
					or(
						and(eq(contato_relacoes.origem, origem), eq(contato_relacoes.destino, destino)),
						and(eq(contato_relacoes.origem, destino), eq(contato_relacoes.destino, origem)),
					),
					eq(contato_relacoes.tipo, tipo),
				),
			);
	else await banco.insert(contato_relacoes).values(relacao).onConflictDoNothing();
}

/**
 * Usuários ativos que podem receber acesso a contatos, por nome.
 *
 * @param banco - Conexão.
 *
 * @returns Id, nome e perfil.
 */
export function usuariosDeEquipe(banco: Banco) {
	return banco
		.select({ id: usuarios.id, nome: usuarios.nome, perfil: usuarios.perfil })
		.from(usuarios)
		.where(
			and(
				eq(usuarios.ativo, true),
				isNotNull(usuarios.senha_hash),
				inArray(usuarios.perfil, ["administrador", "gerente", "corretor"]),
			),
		)
		.orderBy(asc(usuarios.nome), asc(usuarios.id));
}

/**
 * Cônjuge registrado do contato.
 *
 * @param banco - Conexão.
 * @param id - Id do contato.
 *
 * @returns O id do cônjuge, ou `undefined`.
 */
export async function conjugeDe(banco: Banco, id: string) {
	const [vinculo] = await banco
		.select({ parceiro_id: contato_conjuges.parceiro_id })
		.from(contato_conjuges)
		.where(eq(contato_conjuges.contato_id, id));
	return vinculo?.parceiro_id;
}

/**
 * Pessoas físicas que o usuário pode ver e que ainda não têm cônjuge.
 *
 * @param banco - Conexão.
 * @param usuario - Usuário autenticado.
 * @param id - Contato que procura cônjuge (fica de fora).
 *
 * @returns Id e nome, por nome.
 */
export function candidatosAConjuge(banco: Banco, usuario: Usuario, id: string) {
	return banco
		.select({ id: contatos.id, nome: contatos.nome })
		.from(contatos)
		.where(
			and(
				ne(contatos.id, id),
				eq(contatos.tipo_pessoa, "fisica"),
				sql`NOT EXISTS(SELECT 1 FROM contato_conjuges cj WHERE cj.contato_id = ${contatos.id})`,
				contatoVisivel(usuario),
			),
		)
		.orderBy(sql`lower(${contatos.nome})`, contatos.id);
}

/**
 * Trava o contato quando o usuário o acessa: serializa o limite de documentos e a foto.
 *
 * @param banco - Transação.
 * @param usuario - Usuário autenticado.
 * @param id - Id do contato.
 *
 * @returns Verdadeiro quando o contato existe e o usuário o acessa.
 */
export async function travarAcessivel(banco: Banco, usuario: Usuario, id: string) {
	const linhas = await banco
		.select({ id: contatos.id })
		.from(contatos)
		.where(and(eq(contatos.id, id), contatoVisivel(usuario)))
		.for("update");
	return linhas.length > 0;
}

/** Metadados de um documento do contato, nunca o conteúdo. */
const colunasDocumento = {
	id: contato_documentos.id,
	nome: contato_documentos.nome,
	tipo: contato_documentos.tipo,
	mime: contato_documentos.mime,
	criado_em: contato_documentos.criado_em,
	tamanho: sql<number>`(SELECT o.tamanho::int FROM objetos o WHERE o.id = ${contato_documentos.objeto_id})`,
};

/**
 * Documentos do contato, os mais recentes primeiro.
 *
 * @param banco - Transação.
 * @param contatoId - Id do contato.
 *
 * @returns Os metadados.
 */
export function listarDocumentos(banco: Banco, contatoId: string) {
	return banco
		.select(colunasDocumento)
		.from(contato_documentos)
		.where(eq(contato_documentos.contato_id, contatoId))
		.orderBy(desc(contato_documentos.criado_em), contato_documentos.id);
}

/**
 * Quantos documentos o contato tem.
 *
 * @param banco - Transação.
 * @param contatoId - Id do contato.
 *
 * @returns O total.
 */
export async function contarDocumentos(banco: Banco, contatoId: string) {
	const [contagem] = await banco
		.select({ total: count() })
		.from(contato_documentos)
		.where(eq(contato_documentos.contato_id, contatoId));
	return contagem?.total ?? 0;
}

/**
 * Anexa um documento ao contato.
 *
 * @param banco - Transação.
 * @param documento - Linha de `contato_documentos`.
 *
 * @returns Os metadados do documento.
 */
export async function inserirDocumento(
	banco: Banco,
	documento: typeof contato_documentos.$inferInsert,
) {
	const [inserido] = await banco
		.insert(contato_documentos)
		.values(documento)
		.returning(colunasDocumento);
	if (!inserido) throw new Error("Documento não gravado.");
	return inserido;
}

/**
 * Documento do contato com o objeto que guarda o conteúdo.
 *
 * @param banco - Transação.
 * @param contatoId - Id do contato.
 * @param documentoId - Id do documento.
 *
 * @returns Nome, tipo e objeto, ou `undefined`.
 */
export async function lerDocumento(banco: Banco, contatoId: string, documentoId: string) {
	const [documento] = await banco
		.select({
			nome: contato_documentos.nome,
			mime: contato_documentos.mime,
			objeto_id: contato_documentos.objeto_id,
		})
		.from(contato_documentos)
		.where(
			and(eq(contato_documentos.id, documentoId), eq(contato_documentos.contato_id, contatoId)),
		);
	return documento;
}

/**
 * Exclui um documento do contato.
 *
 * @param banco - Transação.
 * @param contatoId - Id do contato.
 * @param documentoId - Id do documento.
 *
 * @returns O objeto do documento, ou `undefined` quando ele não existia.
 */
export async function removerDocumento(banco: Banco, contatoId: string, documentoId: string) {
	const [removido] = await banco
		.delete(contato_documentos)
		.where(
			and(eq(contato_documentos.id, documentoId), eq(contato_documentos.contato_id, contatoId)),
		)
		.returning({ objeto_id: contato_documentos.objeto_id });
	return removido?.objeto_id;
}

/**
 * Foto do contato.
 *
 * @param banco - Transação.
 * @param contatoId - Id do contato.
 *
 * @returns Tipo e objeto, ou `undefined`.
 */
export async function lerFoto(banco: Banco, contatoId: string) {
	const [foto] = await banco
		.select({ mime: contato_fotos.mime, objeto_id: contato_fotos.objeto_id })
		.from(contato_fotos)
		.where(eq(contato_fotos.contato_id, contatoId));
	return foto;
}

/**
 * Grava ou troca a foto do contato.
 *
 * @param banco - Transação, com o contato travado.
 * @param foto - Contato, tipo e objeto.
 *
 * @returns O objeto da foto anterior, se havia uma.
 */
export async function gravarFoto(banco: Banco, foto: typeof contato_fotos.$inferInsert) {
	const anterior = await lerFoto(banco, foto.contato_id);
	await banco
		.insert(contato_fotos)
		.values(foto)
		.onConflictDoUpdate({
			target: contato_fotos.contato_id,
			set: { mime: foto.mime, objeto_id: foto.objeto_id, atualizado_em: sql`now()` },
		});
	return anterior?.objeto_id;
}

/**
 * Grava a foto do contato se ele ainda não tem uma.
 *
 * @param banco - Transação.
 * @param foto - Contato, tipo e objeto.
 *
 * @returns `true` se a foto foi gravada.
 */
export async function gravarFotoSeAusente(banco: Banco, foto: typeof contato_fotos.$inferInsert) {
	const gravadas = await banco
		.insert(contato_fotos)
		.values(foto)
		.onConflictDoNothing({ target: contato_fotos.contato_id })
		.returning({ contato_id: contato_fotos.contato_id });
	return gravadas.length > 0;
}

/**
 * Remove a foto do contato.
 *
 * @param banco - Transação.
 * @param contatoId - Id do contato.
 *
 * @returns O objeto da foto, se havia uma.
 */
export async function removerFoto(banco: Banco, contatoId: string) {
	const [removida] = await banco
		.delete(contato_fotos)
		.where(eq(contato_fotos.contato_id, contatoId))
		.returning({ objeto_id: contato_fotos.objeto_id });
	return removida?.objeto_id;
}

/**
 * Contatos que o usuário pode escolher nos formulários (proprietário, captador, participante), com
 * o nome do cônjuge e se há cônjuge vinculado.
 *
 * @param banco - Conexão.
 * @param usuario - Quem preenche o formulário.
 *
 * @returns Os contatos em ordem de nome.
 */
export function contatosParaFormulario(banco: Banco, usuario: Usuario) {
	return banco
		.select({
			id: contatos.id,
			nome: contatos.nome,
			telefone: contatos.telefone,
			email: contatos.email,
			conjuge_nome: contatos.conjuge_nome,
			tipo_pessoa: contatos.tipo_pessoa,
			possui_conjuge: sql<boolean>`EXISTS(SELECT 1 FROM contato_conjuges cj WHERE cj.contato_id = contatos.id)`,
		})
		.from(contatos)
		.where(contatoVisivel(usuario))
		.orderBy(contatos.nome);
}

/**
 * Trava os contatos até o fim da transação, em ordem de id (a mesma ordem em todas as
 * transações evita impasses).
 *
 * @param banco - Transação em curso.
 * @param ids - Ids dos contatos.
 */
export async function travarContatos(banco: Banco, ids: string[]) {
	if (!ids.length) return;
	await banco
		.select({ id: contatos.id })
		.from(contatos)
		.where(inArray(contatos.id, ids))
		.orderBy(contatos.id)
		.for("update");
}

/**
 * Diz se dois dos contatos dados são cônjuges entre si.
 *
 * @param banco - Conexão ou transação.
 * @param ids - Ids dos contatos.
 *
 * @returns `true` quando algum par é casal.
 */
export async function haCasalEntre(banco: Banco, ids: string[]) {
	if (!ids.length) return false;
	const [casal] = await banco
		.select({ contato_id: contato_conjuges.contato_id })
		.from(contato_conjuges)
		.where(
			and(inArray(contato_conjuges.contato_id, ids), inArray(contato_conjuges.parceiro_id, ids)),
		)
		.limit(1);
	return casal !== undefined;
}

/**
 * Contato com as colunas que qualificam uma parte de contrato (documentos, endereço e dados
 * bancários).
 *
 * @param banco - Conexão ou transação.
 * @param id - Id do contato.
 *
 * @returns O contato, ou `undefined`.
 */
export async function contatoQualificado(banco: Banco, id: string) {
	const [contato] = await banco
		.select({
			id: contatos.id,
			nome: contatos.nome,
			tipo_pessoa: contatos.tipo_pessoa,
			sexo: contatos.sexo,
			cpf: contatos.cpf,
			cnpj: contatos.cnpj,
			rg: contatos.rg,
			orgao_expedidor: contatos.orgao_expedidor,
			nacionalidade: contatos.nacionalidade,
			estado_civil: contatos.estado_civil,
			profissao: contatos.profissao,
			telefone: contatos.telefone,
			email: contatos.email,
			endereco: contatos.endereco,
			dados_bancarios: contatos.dados_bancarios,
		})
		.from(contatos)
		.where(eq(contatos.id, id));
	return contato;
}

/**
 * Tenta a trava de retenção (só uma execução por vez) e, com ela, bloqueia novos vínculos de
 * contatos com imóveis até o fim da transação: um vínculo gravado agora suspende o prazo.
 *
 * @param banco - Transação em curso.
 * @param trava - Número da trava consultiva.
 *
 * @returns `true` quando esta execução ficou com a trava.
 */
export async function travarRetencao(banco: Banco, trava: number) {
	const { rows } = await banco.execute<{ ok: boolean }>(
		sql`SELECT pg_try_advisory_xact_lock(${trava}) AS ok`,
	);
	if (!rows[0]?.ok) return false;
	await banco.execute(sql`LOCK TABLE contato_imoveis, imovel_proprietarios, imoveis IN SHARE MODE`);
	return true;
}

/**
 * Exclui os documentos de contatos sem vínculo há o prazo informado e anota cada exclusão no
 * histórico do contato, sem autor (é automática).
 *
 * @param banco - Transação em curso, com a trava de retenção.
 * @param dias - Prazo sem vínculo, em dias.
 *
 * @returns Os documentos excluídos.
 */
export async function excluirDocumentosVencidos(banco: Banco, dias: number) {
	const excluidos = await banco
		.delete(contato_documentos)
		.where(
			and(
				lte(contato_documentos.sem_vinculo_desde, sql`now() - make_interval(days => ${dias})`),
				sql`NOT contato_tem_vinculo(${contato_documentos.contato_id})`,
			),
		)
		.returning({
			id: contato_documentos.id,
			contato_id: contato_documentos.contato_id,
			objeto_id: contato_documentos.objeto_id,
		});
	if (excluidos.length)
		await banco.insert(contato_historico).values(
			excluidos.map((documento) => ({
				contato_id: documento.contato_id,
				texto: `Documento excluído automaticamente após ${String(dias)} dias sem vínculo: ${documento.id}`,
			})),
		);
	return excluidos;
}
