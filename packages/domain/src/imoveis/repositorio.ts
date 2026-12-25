// Consultas dos imóveis e do catálogo de características. Só este arquivo conhece as tabelas; o
// serviço decide o resto.
import {
	and,
	count,
	desc,
	eq,
	getTableColumns,
	gt,
	inArray,
	isNotNull,
	notInArray,
	sql,
} from "drizzle-orm";

import { schema } from "@crm/database";

import { contatoVisivel } from "../acesso/acessoContatos";
import { filtrarConsulta, imovelVisivel } from "../acesso/acessoImoveis";

import type { Banco } from "@crm/database";

import type { DadosImovel, Executor, Imovel, ProprietarioVinculado, Usuario } from "../comum/tipos";

const {
	arquivo_eventos,
	caracteristicas,
	contatos,
	contratos,
	imovel_caracteristicas,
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
 * Quem cadastrou o imóvel.
 *
 * @param banco - Conexão.
 * @param id - Id do imóvel.
 *
 * @returns O autor, ou `undefined` se o imóvel não existe.
 */
export async function autorDoImovel(banco: Banco, id: string) {
	const [imovel] = await banco
		.select({ criado_por: imoveis.criado_por })
		.from(imoveis)
		.where(eq(imoveis.id, id));
	return imovel;
}

/**
 * Diz se o imóvel tem algum contrato, inclusive excluído (a exclusão do contrato guarda o histórico).
 *
 * @param banco - Transação em curso.
 * @param id - Id do imóvel.
 *
 * @returns `true` se houver contrato.
 */
export async function possuiContrato(banco: Banco, id: string) {
	const [contrato] = await banco
		.select({ id: contratos.id })
		.from(contratos)
		.where(eq(contratos.imovel_id, id))
		.limit(1);
	return contrato !== undefined;
}

/**
 * Exclui o imóvel; fotos, características e vínculos saem em cascata.
 *
 * @param banco - Transação em curso, com o imóvel travado.
 * @param id - Id do imóvel.
 *
 * @returns Os objetos que as fotos e os documentos do imóvel usavam, para soltar depois da
 *   transação.
 */
export async function excluirImovel(banco: Banco, id: string) {
	const fotos = await banco
		.select({ objeto_id: imovel_fotos.objeto_id })
		.from(imovel_fotos)
		.where(and(eq(imovel_fotos.imovel_id, id), isNotNull(imovel_fotos.objeto_id)));
	const documentos = await banco
		.select({ objeto_id: imovel_documentos.objeto_id })
		.from(imovel_documentos)
		.where(eq(imovel_documentos.imovel_id, id));
	await banco.delete(imoveis).where(eq(imoveis.id, id));
	return [
		...fotos.flatMap((foto) => (foto.objeto_id ? [foto.objeto_id] : [])),
		...documentos.map((documento) => documento.objeto_id),
	];
}

/**
 * Fotos do imóvel na ordem da galeria, capa primeiro.
 *
 * @param banco - Conexão.
 * @param imovelId - Id do imóvel.
 *
 * @returns Id, URL, ordem, capa, título e objeto de cada foto, e se ela está no armazenamento.
 */
export async function fotosDoImovel(banco: Banco, imovelId: string) {
	const fotos = await banco
		.select({
			id: imovel_fotos.id,
			url: sql<string>`${imovel_fotos.url}`,
			ordem: imovel_fotos.ordem,
			is_capa: imovel_fotos.is_capa,
			titulo: imovel_fotos.titulo,
			objeto_id: imovel_fotos.objeto_id,
		})
		.from(imovel_fotos)
		.where(eq(imovel_fotos.imovel_id, imovelId))
		.orderBy(desc(imovel_fotos.is_capa), imovel_fotos.ordem, imovel_fotos.id);
	return fotos.map(({ objeto_id: objetoId, ...foto }) => ({
		...foto,
		armazenada: objetoId !== null,
	}));
}

/**
 * Objetos usados pelas fotos dadas de um imóvel.
 *
 * @param banco - Transação em curso, com o imóvel travado.
 * @param imovelId - Id do imóvel.
 * @param ids - Ids das fotos.
 *
 * @returns Os ids dos objetos.
 */
export async function objetosDasFotos(banco: Banco, imovelId: string, ids: string[]) {
	const linhas = await banco
		.select({ objeto_id: imovel_fotos.objeto_id })
		.from(imovel_fotos)
		.where(and(eq(imovel_fotos.imovel_id, imovelId), inArray(imovel_fotos.id, ids)));
	return linhas.flatMap((linha) => (linha.objeto_id ? [linha.objeto_id] : []));
}

/** Foto de uma galeria nova: um objeto do armazenamento ou um link externo, e o título. */
export type FotoNova =
	| { objeto_id: string; link?: undefined; titulo?: string | null }
	| { link: string; objeto_id?: undefined; titulo?: string | null };

/**
 * Grava as fotos de um imóvel novo; a primeira é a capa.
 *
 * @param banco - Transação em curso.
 * @param imovelId - Id do imóvel.
 * @param fotos - Links (`string`) ou fotos com objeto, na ordem da galeria.
 */
export async function inserirFotos(banco: Banco, imovelId: string, fotos: (string | FotoNova)[]) {
	if (!fotos.length) return;
	await banco.insert(imovel_fotos).values(
		fotos.map((foto, ordem) => ({
			...(typeof foto === "string" ? { link: foto } : foto),
			imovel_id: imovelId,
			ordem,
			is_capa: ordem === 0,
		})),
	);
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
 * Autor e visibilidade dos imóveis cujas galerias usam um objeto.
 *
 * @param banco - Conexão.
 * @param objetoId - Id do objeto.
 *
 * @returns Os imóveis; vazio quando nenhuma galeria usa o objeto.
 */
export function imoveisDoObjeto(banco: Banco, objetoId: string) {
	return banco
		.select({ criado_por: imoveis.criado_por, visivel_corretores: imoveis.visivel_corretores })
		.from(imovel_fotos)
		.innerJoin(imoveis, eq(imoveis.id, imovel_fotos.imovel_id))
		.where(eq(imovel_fotos.objeto_id, objetoId));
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
				isNotNull(usuarios.senha_hash),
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
 * Documento com o objeto e o autor do imóvel dono dele.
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
			objeto_id: imovel_documentos.objeto_id,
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
 * @returns O autor do imóvel e o objeto do documento, ou `undefined` sem documento.
 */
export async function travarDonoDoDocumento(banco: Banco, id: string) {
	const [documento] = await banco
		.select({ dono: imoveis.criado_por, objeto_id: imovel_documentos.objeto_id })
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

/**
 * Características associadas ao imóvel, na ordem do catálogo.
 *
 * @param banco - Conexão ou transação.
 * @param imovelId - Id do imóvel.
 *
 * @returns As características.
 */
export function caracteristicasDoImovel(banco: Banco, imovelId: string) {
	return banco
		.select(getTableColumns(caracteristicas))
		.from(caracteristicas)
		.innerJoin(
			imovel_caracteristicas,
			eq(imovel_caracteristicas.caracteristica_codigo, caracteristicas.codigo),
		)
		.where(eq(imovel_caracteristicas.imovel_id, imovelId))
		.orderBy(caracteristicas.ordem, caracteristicas.codigo);
}

/**
 * Características do catálogo pelos códigos, na ordem do catálogo.
 *
 * @param banco - Conexão ou transação.
 * @param codigos - Códigos procurados.
 *
 * @returns As características encontradas.
 */
export async function caracteristicasPorCodigo(banco: Banco, codigos: string[]) {
	if (!codigos.length) return [];
	return banco
		.select(getTableColumns(caracteristicas))
		.from(caracteristicas)
		.where(inArray(caracteristicas.codigo, codigos))
		.orderBy(caracteristicas.ordem, caracteristicas.codigo);
}

/**
 * Substitui as características do imóvel pelo conjunto informado.
 *
 * @param banco - Transação em curso.
 * @param imovelId - Id do imóvel.
 * @param codigos - Códigos que o imóvel passa a ter.
 */
export async function substituirCaracteristicas(banco: Banco, imovelId: string, codigos: string[]) {
	await banco
		.delete(imovel_caracteristicas)
		.where(
			and(
				eq(imovel_caracteristicas.imovel_id, imovelId),
				codigos.length ?
					notInArray(imovel_caracteristicas.caracteristica_codigo, codigos)
				:	undefined,
			),
		);
	if (codigos.length)
		await banco
			.insert(imovel_caracteristicas)
			.values(codigos.map((codigo) => ({ imovel_id: imovelId, caracteristica_codigo: codigo })))
			.onConflictDoNothing();
}

/**
 * Quais dos usuários são responsáveis ativos (gestão ou corretor).
 *
 * @param banco - Conexão ou transação.
 * @param ids - Ids procurados.
 *
 * @returns Os ids encontrados.
 */
export async function responsaveisAtivosEntre(banco: Banco, ids: string[]) {
	if (!ids.length) return [];
	const linhas = await banco
		.select({ id: usuarios.id })
		.from(usuarios)
		.where(
			and(
				inArray(usuarios.id, ids),
				eq(usuarios.ativo, true),
				isNotNull(usuarios.senha_hash),
				inArray(usuarios.perfil, ["administrador", "gerente", "corretor"]),
			),
		);
	return linhas.map((linha) => linha.id);
}

/**
 * Nomes de usuários pelos ids.
 *
 * @param banco - Conexão.
 * @param ids - Ids procurados.
 *
 * @returns Id e nome de cada um encontrado.
 */
export async function nomesDeUsuarios(banco: Banco, ids: string[]) {
	if (!ids.length) return [];
	return banco
		.select({ id: usuarios.id, nome: usuarios.nome })
		.from(usuarios)
		.where(inArray(usuarios.id, ids));
}

/**
 * Contatos entre os ids que o usuário pode ver (sem usuário, todos os existentes).
 *
 * @param banco - Conexão ou transação.
 * @param ids - Ids procurados.
 * @param usuario - Quem consulta.
 *
 * @returns Id e nome de cada contato visível.
 */
export async function contatosVisiveisEntre(banco: Banco, ids: string[], usuario?: Usuario) {
	if (!ids.length) return [];
	return banco
		.select({ id: contatos.id, nome: contatos.nome })
		.from(contatos)
		.where(and(inArray(contatos.id, ids), usuario ? contatoVisivel(usuario) : undefined));
}

/**
 * Substitui os proprietários do imóvel.
 *
 * @param banco - Transação em curso.
 * @param imovelId - Id do imóvel.
 * @param proprietarios - Contatos e participações.
 */
export async function substituirProprietarios(
	banco: Banco,
	imovelId: string,
	proprietarios: ProprietarioVinculado[],
) {
	await banco.delete(imovel_proprietarios).where(eq(imovel_proprietarios.imovel_id, imovelId));
	if (proprietarios.length)
		await banco.insert(imovel_proprietarios).values(
			proprietarios.map((proprietario) => ({
				imovel_id: imovelId,
				contato_id: proprietario.id,
				percentual: String(proprietario.percentual),
			})),
		);
}

/**
 * Se o imóvel tem algum proprietário vinculado (mesmo que o usuário não veja o contato).
 *
 * @param banco - Conexão.
 * @param imovelId - Id do imóvel.
 *
 * @returns `true` quando há proprietário.
 */
export async function temProprietario(banco: Banco, imovelId: string) {
	const [proprietario] = await banco
		.select({ id: imovel_proprietarios.id })
		.from(imovel_proprietarios)
		.where(eq(imovel_proprietarios.imovel_id, imovelId))
		.limit(1);
	return proprietario !== undefined;
}

/**
 * Participação de um proprietário no imóvel.
 *
 * @param banco - Conexão ou transação.
 * @param imovelId - Id do imóvel.
 * @param contatoId - Id do proprietário.
 *
 * @returns O percentual, ou `null` quando não está informado.
 */
export async function percentualDoProprietario(banco: Banco, imovelId: string, contatoId: string) {
	const [participacao] = await banco
		.select({ percentual: imovel_proprietarios.percentual })
		.from(imovel_proprietarios)
		.where(
			and(
				eq(imovel_proprietarios.imovel_id, imovelId),
				eq(imovel_proprietarios.contato_id, contatoId),
			),
		);
	return participacao?.percentual ?? null;
}

/**
 * Fechamentos registrados pela imobiliária para o imóvel, os mais recentes primeiro.
 *
 * @param banco - Conexão.
 * @param imovelId - Id do imóvel.
 *
 * @returns Data, comissão, modalidade e valores de cada fechamento.
 */
export function fechamentosDoImovel(banco: Banco, imovelId: string) {
	return banco
		.select({
			id: arquivo_eventos.id,
			data_evento: arquivo_eventos.data_evento,
			comissao: arquivo_eventos.comissao,
			modalidade: sql<string | null>`${arquivo_eventos.dados}->>'finalidade'`,
			valor_venda: sql<string | null>`${arquivo_eventos.dados}->>'valor_venda'`,
			valor_aluguel: sql<string | null>`${arquivo_eventos.dados}->>'valor_aluguel'`,
		})
		.from(arquivo_eventos)
		.where(and(eq(arquivo_eventos.imovel_id, imovelId), eq(arquivo_eventos.origem, "imobiliaria")))
		.orderBy(desc(arquivo_eventos.data_evento), desc(arquivo_eventos.criado_em));
}

/**
 * Último preço de venda realizado do imóvel, registrado no Arquivo.
 *
 * @param banco - Conexão.
 * @param imovelId - Id do imóvel.
 *
 * @returns O valor (texto), ou `null` sem venda registrada.
 */
export async function valorVendaRealizado(banco: Banco, imovelId: string) {
	const valor = sql<string>`${arquivo_eventos.dados}->>'valor_venda'`;
	const [linha] = await banco
		.select({ valor })
		.from(arquivo_eventos)
		.where(
			and(
				eq(arquivo_eventos.imovel_id, imovelId),
				sql`${arquivo_eventos.dados}->>'status' = 'vendido'`,
				gt(sql`(${arquivo_eventos.dados}->>'valor_venda')::numeric`, 0),
			),
		)
		.orderBy(desc(arquivo_eventos.data_evento), desc(arquivo_eventos.criado_em))
		.limit(1);
	return linha?.valor ?? null;
}

/**
 * Documentos do imóvel, sem o conteúdo, os mais recentes primeiro.
 *
 * @param banco - Conexão.
 * @param imovelId - Id do imóvel.
 *
 * @returns Id, tipo, nome e data de cada documento.
 */
export function documentosDoImovel(banco: Banco, imovelId: string) {
	return banco
		.select({
			id: imovel_documentos.id,
			tipo: imovel_documentos.tipo,
			nome: imovel_documentos.nome,
			criado_em: imovel_documentos.criado_em,
		})
		.from(imovel_documentos)
		.where(eq(imovel_documentos.imovel_id, imovelId))
		.orderBy(desc(imovel_documentos.criado_em));
}

/** Preço por m² médio na cidade e no bairro, com o tamanho de cada amostra. */
export interface Comparacao {
	amostra_cidade: number;
	cidade: string | null;
	amostra_bairro: number;
	bairro: string | null;
}

/**
 * Preço médio por m² de imóveis semelhantes (mesmo tipo e cidade, disponíveis, visíveis ao
 * usuário) para venda e aluguel. A venda usa o último preço realizado quando houver. Fica em SQL:
 * são agregados sobre expressões de área e preço.
 *
 * @param executor - Conexão.
 * @param imovel - Imóvel comparado.
 * @param usuario - Quem consulta.
 *
 * @returns As comparações de venda e de aluguel.
 */
export async function comparacoesDeMercado(
	executor: Executor,
	imovel: Pick<Imovel, "id" | "tipo_imovel" | "cidade" | "bairro">,
	usuario: Usuario,
) {
	const area =
		"(CASE WHEN lower(i.tipo_imovel) ~ 'terreno|lote' THEN COALESCE(NULLIF(i.area_terreno,0),NULLIF(i.area_total,0),NULLIF(i.area_util,0)) ELSE COALESCE(NULLIF(i.area_util,0),NULLIF((i.dados_complementares->>'area_construida')::numeric,0),NULLIF(i.area_total,0)) END)";
	const valores: unknown[] = [imovel.id, imovel.tipo_imovel, imovel.cidade];
	const where = filtrarConsulta(
		`WHERE i.id<>$1 AND lower(i.tipo_imovel)=lower($2) AND lower(i.cidade)=lower($3) AND i.status='disponivel' AND i.ativo IS DISTINCT FROM FALSE AND ${area}>0`,
		valores,
		usuario,
	);
	const bairro = valores.push(imovel.bairro || "");
	const precoVenda =
		"COALESCE((SELECT (ae.dados->>'valor_venda')::numeric FROM arquivo_eventos ae WHERE ae.imovel_id=i.id AND ae.dados->>'status'='vendido' AND (ae.dados->>'valor_venda')::numeric>0 ORDER BY ae.data_evento DESC,ae.criado_em DESC LIMIT 1),i.valor_venda)";
	const comparacoes: Record<string, Comparacao> = {};
	for (const modalidade of ["venda", "aluguel"]) {
		const preco = modalidade === "venda" ? precoVenda : "i.valor_aluguel";
		const { rows } = await executor.query<Comparacao>(
			`SELECT count(*)::int AS amostra_cidade, avg(${preco}/${area}) AS cidade, count(*) FILTER(WHERE lower(i.bairro)=lower($${String(bairro)}))::int AS amostra_bairro, avg(${preco}/${area}) FILTER(WHERE lower(i.bairro)=lower($${String(bairro)})) AS bairro FROM imoveis i ${where} AND ${preco}>0 AND '${modalidade}'=ANY(string_to_array(i.finalidade,'_'))`,
			valores,
		);
		const [comparacao] = rows;
		if (comparacao) comparacoes[modalidade] = comparacao;
	}
	return comparacoes;
}

/**
 * Grava alterações nas colunas do imóvel. Fica em SQL porque as colunas `numeric` chegam
 * validadas como número, e o Drizzle as quer em texto. Sem colunas, só marca a atualização.
 *
 * @param executor - Transação em curso, com o imóvel travado.
 * @param id - Id do imóvel.
 * @param alteracoes - Colunas alteradas.
 *
 * @returns O imóvel gravado.
 */
export async function atualizarColunas(executor: Executor, id: string, alteracoes: DadosImovel) {
	const colunas = Object.keys(alteracoes);
	const { rows } = await executor.query<Imovel>(
		`UPDATE imoveis SET ${colunas.length ? colunas.map((coluna, posicao) => `${coluna}=$${String(posicao + 1)}`).join(",") : "atualizado_em=now()"} WHERE id=$${String(colunas.length + 1)} RETURNING *`,
		[...Object.values(alteracoes), id],
	);
	const [atualizado] = rows;
	if (!atualizado) throw new Error("Imóvel não atualizado.");
	return atualizado;
}
