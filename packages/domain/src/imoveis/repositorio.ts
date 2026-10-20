// Consultas dos imóveis e do catálogo de características. Só este arquivo conhece as tabelas; o
// serviço decide o resto.
import { and, count, desc, eq, getTableColumns, inArray, sql } from "drizzle-orm";

import { schema } from "@crm/database";

import { contatoVisivel } from "../acesso/acessoContatos";
import { imovelVisivel } from "../acesso/acessoImoveis";

import type { Banco } from "@crm/database";

import type { DadosImovel, Executor, Imovel, Usuario } from "../comum/tipos";

const {
	caracteristicas,
	contatos,
	imovel_documentos,
	imovel_fotos,
	imovel_historico,
	imovel_proprietarios,
	imoveis,
	usuarios,
} = schema;

/**
 * Catálogo completo de características, inclusive as desativadas (imóveis antigos as mantêm).
 *
 * @param banco - Conexão.
 *
 * @returns As características na ordem de exibição.
 */
export function catalogoCaracteristicas(banco: Banco) {
	return banco
		.select(getTableColumns(caracteristicas))
		.from(caracteristicas)
		.orderBy(caracteristicas.ordem, caracteristicas.codigo);
}

/**
 * Quantos dos códigos existem no catálogo.
 *
 * @param banco - Conexão.
 * @param codigos - Códigos de características.
 *
 * @returns Os códigos encontrados.
 */
export async function codigosNoCatalogo(banco: Banco, codigos: string[]) {
	if (!codigos.length) return [];
	const linhas = await banco
		.select({ codigo: caracteristicas.codigo })
		.from(caracteristicas)
		.where(inArray(caracteristicas.codigo, codigos));
	return linhas.map((linha) => linha.codigo);
}

/**
 * Tipos de imóvel já cadastrados, inclusive os importados fora da lista de base.
 *
 * @param banco - Conexão.
 *
 * @returns Os tipos, sem repetição.
 */
export async function tiposCadastrados(banco: Banco) {
	const linhas = await banco
		.selectDistinct({ tipo: imoveis.tipo_imovel })
		.from(imoveis)
		.orderBy(imoveis.tipo_imovel);
	return linhas.map((linha) => linha.tipo);
}

/**
 * Imóvel com todas as colunas.
 *
 * @param banco - Conexão ou transação.
 * @param id - Id do imóvel.
 * @param travar - Trava a linha até o fim da transação.
 *
 * @returns O imóvel, ou `undefined`.
 */
export async function buscarImovel(
	banco: Banco,
	id: string,
	travar = false,
): Promise<Imovel | undefined> {
	const consulta = banco.select(getTableColumns(imoveis)).from(imoveis).where(eq(imoveis.id, id));
	const [imovel] = await (travar ? consulta.for("update") : consulta);
	return imovel;
}

/**
 * Cadastra um imóvel com as colunas recebidas. Fica em SQL porque as colunas `numeric` chegam
 * validadas como número, e o Drizzle as quer em texto.
 *
 * @param executor - Transação em curso.
 * @param dados - Colunas do imóvel, já validadas.
 *
 * @returns O imóvel gravado.
 */
export async function inserirImovel(executor: Executor, dados: DadosImovel) {
	const colunas = Object.keys(dados);
	const { rows } = await executor.query<Imovel>(
		`INSERT INTO imoveis (${colunas.join(", ")}) VALUES (${colunas.map((_, posicao) => `$${posicao + 1}`).join(", ")}) RETURNING *`,
		Object.values(dados),
	);
	const [criado] = rows;
	if (!criado) throw new Error("Imóvel não cadastrado.");
	return criado;
}

/**
 * Exclui o imóvel; fotos, características e vínculos saem em cascata.
 *
 * @param banco - Transação em curso, com o imóvel travado.
 * @param id - Id do imóvel.
 */
export async function excluirImovel(banco: Banco, id: string) {
	await banco.delete(imoveis).where(eq(imoveis.id, id));
}

/**
 * Fotos do imóvel na ordem da galeria, capa primeiro.
 *
 * @param banco - Conexão.
 * @param imovelId - Id do imóvel.
 *
 * @returns Id, URL, ordem, capa e título de cada foto.
 */
export function fotosDoImovel(banco: Banco, imovelId: string) {
	return banco
		.select({
			id: imovel_fotos.id,
			url: imovel_fotos.url,
			ordem: imovel_fotos.ordem,
			is_capa: imovel_fotos.is_capa,
			titulo: imovel_fotos.titulo,
		})
		.from(imovel_fotos)
		.where(eq(imovel_fotos.imovel_id, imovelId))
		.orderBy(desc(imovel_fotos.is_capa), imovel_fotos.ordem, imovel_fotos.id);
}

/**
 * Grava as fotos de um imóvel novo; a primeira é a capa.
 *
 * @param banco - Transação em curso.
 * @param imovelId - Id do imóvel.
 * @param urls - URLs na ordem da galeria.
 */
export async function inserirFotos(banco: Banco, imovelId: string, urls: string[]) {
	if (!urls.length) return;
	await banco
		.insert(imovel_fotos)
		.values(urls.map((url, ordem) => ({ imovel_id: imovelId, url, ordem, is_capa: ordem === 0 })));
}

/**
 * Últimas 50 alterações registradas do imóvel.
 *
 * @param banco - Conexão.
 * @param imovelId - Id do imóvel.
 *
 * @returns Campos alterados e data de cada registro.
 */
export function historicoDoImovel(banco: Banco, imovelId: string) {
	return banco
		.select({ campos: imovel_historico.campos, criado_em: imovel_historico.criado_em })
		.from(imovel_historico)
		.where(eq(imovel_historico.imovel_id, imovelId))
		.orderBy(desc(imovel_historico.criado_em))
		.limit(50);
}

/**
 * Proprietários do imóvel que o usuário pode ver como contatos.
 *
 * @param banco - Conexão.
 * @param usuario - Quem consulta.
 * @param imovelId - Id do imóvel.
 *
 * @returns Id, nome e participação (`numeric`, em texto) de cada um.
 */
export function proprietariosVisiveis(banco: Banco, usuario: Usuario, imovelId: string) {
	return banco
		.select({
			id: contatos.id,
			nome: contatos.nome,
			percentual: imovel_proprietarios.percentual,
		})
		.from(imovel_proprietarios)
		.innerJoin(contatos, eq(contatos.id, imovel_proprietarios.contato_id))
		.where(and(eq(imovel_proprietarios.imovel_id, imovelId), contatoVisivel(usuario)));
}

/** Imóvel da lista, com a foto de capa. */
export type ImovelListado = Imovel & { foto_capa: string | null };

/**
 * Imóveis de uma página, os mais novos primeiro. Os filtros do catálogo chegam em SQL com os
 * parâmetros numerados, sobre o apelido `i`.
 *
 * @param executor - Conexão.
 * @param filtro - Condição, valores e expressão de “tem localização”.
 * @param filtro.where - Condição com os parâmetros numerados.
 * @param filtro.valores - Valores dos parâmetros.
 * @param filtro.localizado - Expressão verdadeira para imóveis com coordenadas.
 * @param pagina - Tamanho e deslocamento da página.
 * @param pagina.limite - Imóveis por página.
 * @param pagina.deslocamento - Imóveis antes da página.
 *
 * @returns Total, total com localização e os imóveis da página.
 */
export async function listarImoveis(
	executor: Executor,
	filtro: { where: string; valores: unknown[]; localizado: string },
	pagina: { limite: number; deslocamento: number },
) {
	const { where, valores, localizado } = filtro;
	const { rows: contagem } = await executor.query<{ total: number; com_localizacao: number }>(
		`SELECT count(*)::int AS total, count(*) FILTER (WHERE ${localizado})::int AS com_localizacao FROM imoveis i ${where}`,
		valores,
	);
	const { rows } = await executor.query<ImovelListado>(
		`SELECT i.*, (SELECT url FROM imovel_fotos f WHERE f.imovel_id = i.id ORDER BY f.is_capa DESC, f.ordem, f.id LIMIT 1) AS foto_capa
      FROM imoveis i ${where} ORDER BY i.criado_em DESC, i.id DESC
      LIMIT $${valores.length + 1} OFFSET $${valores.length + 2}`,
		[...valores, pagina.limite, pagina.deslocamento],
	);
	return {
		total: contagem[0]?.total ?? 0,
		comLocalizacao: contagem[0]?.com_localizacao ?? 0,
		imoveis: rows,
	};
}

/**
 * Trava o imóvel para alterar a galeria e devolve quem o criou.
 *
 * @param banco - Transação em curso.
 * @param id - Id do imóvel.
 *
 * @returns O autor do imóvel, ou `undefined` sem imóvel.
 */
export async function travarParaGaleria(banco: Banco, id: string) {
	const [imovel] = await banco
		.select({ criado_por: imoveis.criado_por })
		.from(imoveis)
		.where(eq(imoveis.id, id))
		.for("update");
	return imovel;
}

/**
 * Acrescenta uma foto ao fim da galeria.
 *
 * @param banco - Transação em curso, com o imóvel travado.
 * @param foto - Imóvel, URL, posição e se é a capa.
 */
export async function inserirFoto(banco: Banco, foto: typeof imovel_fotos.$inferInsert) {
	await banco.insert(imovel_fotos).values(foto);
}

/**
 * Regrava a ordem da galeria: a primeira foto da lista vira a capa.
 *
 * @param banco - Transação em curso, com o imóvel travado.
 * @param imovelId - Id do imóvel.
 * @param ids - Ids das fotos na nova ordem.
 */
export async function ordenarFotos(banco: Banco, imovelId: string, ids: string[]) {
	await banco
		.update(imovel_fotos)
		.set({ is_capa: false })
		.where(eq(imovel_fotos.imovel_id, imovelId));
	for (const [ordem, id] of ids.entries())
		await banco
			.update(imovel_fotos)
			.set({ ordem, is_capa: ordem === 0 })
			.where(and(eq(imovel_fotos.id, id), eq(imovel_fotos.imovel_id, imovelId)));
}

/**
 * Remove fotos da galeria.
 *
 * @param banco - Transação em curso, com o imóvel travado.
 * @param imovelId - Id do imóvel.
 * @param ids - Ids das fotos.
 */
export async function removerFotos(banco: Banco, imovelId: string, ids: string[]) {
	await banco
		.delete(imovel_fotos)
		.where(and(eq(imovel_fotos.imovel_id, imovelId), inArray(imovel_fotos.id, ids)));
}

/**
 * Altera o título de uma foto.
 *
 * @param banco - Transação em curso, com o imóvel travado.
 * @param imovelId - Id do imóvel.
 * @param id - Id da foto.
 * @param titulo - Título novo, ou `null` para limpar.
 *
 * @returns `true` quando a foto existe no imóvel.
 */
export async function renomearFoto(
	banco: Banco,
	imovelId: string,
	id: string,
	titulo: string | null,
) {
	const alteradas = await banco
		.update(imovel_fotos)
		.set({ titulo })
		.where(and(eq(imovel_fotos.id, id), eq(imovel_fotos.imovel_id, imovelId)))
		.returning({ id: imovel_fotos.id });
	return alteradas.length > 0;
}

/**
 * Autor e visibilidade do imóvel dono de uma foto, pela URL.
 *
 * @param banco - Conexão.
 * @param url - URL da foto.
 *
 * @returns O imóvel, ou `undefined` quando nenhuma foto usa a URL.
 */
export async function imovelDaFoto(banco: Banco, url: string) {
	const [imovel] = await banco
		.select({ criado_por: imoveis.criado_por, visivel_corretores: imoveis.visivel_corretores })
		.from(imovel_fotos)
		.innerJoin(imoveis, eq(imoveis.id, imovel_fotos.imovel_id))
		.where(eq(imovel_fotos.url, url))
		.limit(1);
	return imovel;
}

/**
 * Responsáveis que os formulários oferecem: usuários ativos da gestão e corretores.
 *
 * @param banco - Conexão.
 *
 * @returns Id e nome, em ordem de nome.
 */
export function responsaveisAtivos(banco: Banco) {
	return banco
		.select({ id: usuarios.id, nome: usuarios.nome })
		.from(usuarios)
		.where(
			and(
				eq(usuarios.ativo, true),
				inArray(usuarios.perfil, ["administrador", "gerente", "corretor"]),
			),
		)
		.orderBy(usuarios.nome);
}

/**
 * Imóveis que o usuário pode escolher nos formulários, e se já têm contrato ativo.
 *
 * @param banco - Conexão.
 * @param usuario - Quem preenche o formulário.
 *
 * @returns Os imóveis em ordem de código de referência.
 */
export function imoveisParaFormulario(banco: Banco, usuario: Usuario) {
	return banco
		.select({
			id: imoveis.id,
			titulo: imoveis.titulo,
			tipo_imovel: imoveis.tipo_imovel,
			codigo_referencia: imoveis.codigo_referencia,
			possui_contrato: sql<boolean>`EXISTS(SELECT 1 FROM contratos c WHERE c.imovel_id = imoveis.id AND c.excluido_em IS NULL)`,
		})
		.from(imoveis)
		.where(imovelVisivel(usuario))
		.orderBy(imoveis.codigo_referencia);
}

/**
 * Trava o imóvel para alterar os documentos e devolve quem o criou.
 *
 * @param banco - Transação em curso.
 * @param id - Id do imóvel.
 *
 * @returns O autor, ou `undefined` sem imóvel.
 */
export async function travarParaDocumentos(banco: Banco, id: string) {
	const [imovel] = await banco
		.select({ criado_por: imoveis.criado_por })
		.from(imoveis)
		.where(eq(imoveis.id, id))
		.for("update");
	return imovel;
}

/**
 * Quantos documentos o imóvel tem.
 *
 * @param banco - Transação em curso.
 * @param imovelId - Id do imóvel.
 *
 * @returns O total.
 */
export async function totalDocumentos(banco: Banco, imovelId: string) {
	const [contagem] = await banco
		.select({ total: count() })
		.from(imovel_documentos)
		.where(eq(imovel_documentos.imovel_id, imovelId));
	return contagem?.total ?? 0;
}

/**
 * Grava um documento do imóvel.
 *
 * @param banco - Transação em curso, com o imóvel travado.
 * @param documento - Imóvel, tipo, nome, conteúdo e autor.
 *
 * @returns O id do documento.
 */
export async function inserirDocumento(
	banco: Banco,
	documento: typeof imovel_documentos.$inferInsert,
): Promise<string> {
	const [criado] = await banco
		.insert(imovel_documentos)
		.values(documento)
		.returning({ id: imovel_documentos.id });
	if (!criado) throw new Error("Documento não gravado.");
	return criado.id;
}

/**
 * Documento com o conteúdo e o autor do imóvel dono dele.
 *
 * @param banco - Conexão.
 * @param id - Id do documento.
 *
 * @returns O documento, ou `undefined`.
 */
export async function buscarDocumento(banco: Banco, id: string) {
	const [documento] = await banco
		.select({
			tipo: imovel_documentos.tipo,
			nome: imovel_documentos.nome,
			conteudo: imovel_documentos.conteudo,
			dono: imoveis.criado_por,
		})
		.from(imovel_documentos)
		.innerJoin(imoveis, eq(imoveis.id, imovel_documentos.imovel_id))
		.where(eq(imovel_documentos.id, id));
	return documento;
}

/**
 * Trava o imóvel dono de um documento, sem ler o conteúdo.
 *
 * @param banco - Transação em curso.
 * @param id - Id do documento.
 *
 * @returns O autor do imóvel, ou `undefined` sem documento.
 */
export async function travarDonoDoDocumento(banco: Banco, id: string) {
	const [documento] = await banco
		.select({ dono: imoveis.criado_por })
		.from(imovel_documentos)
		.innerJoin(imoveis, eq(imoveis.id, imovel_documentos.imovel_id))
		.where(eq(imovel_documentos.id, id))
		.for("update", { of: imoveis });
	return documento;
}

/**
 * Remove um documento.
 *
 * @param banco - Transação em curso, com o imóvel travado.
 * @param id - Id do documento.
 */
export async function removerDocumento(banco: Banco, id: string) {
	await banco.delete(imovel_documentos).where(eq(imovel_documentos.id, id));
}
