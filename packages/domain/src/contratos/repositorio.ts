// Consultas dos contratos (tabelas `contratos`, `contrato_versoes`, `contrato_documentos`,
// `contrato_configuracao` e `imoveis_proprios_config`). Só este arquivo conhece as tabelas; o
// serviço decide o resto.
import { and, count, desc, eq, isNull, lte, or, sql } from "drizzle-orm";

import { schema } from "@crm/database";

import type { Banco } from "@crm/database";
import type { AgreementSettingsData, OwnedPropertyData } from "@crm/shared";

const {
	contrato_documentos,
	contrato_configuracao,
	contrato_versoes,
	contratos,
	imoveis,
	imoveis_proprios_config,
} = schema;

/** Colunas de um contrato que as respostas expõem. */
const colunasContrato = {
	id: contratos.id,
	criado_por: contratos.criado_por,
	imovel_id: contratos.imovel_id,
	titulo: contratos.titulo,
	dados: contratos.dados,
	versao: contratos.versao,
	criado_em: contratos.criado_em,
	atualizado_em: contratos.atualizado_em,
};

/** Metadados de um arquivo anexado, sem o conteúdo. */
const colunasDocumento = {
	id: contrato_documentos.id,
	nome: contrato_documentos.nome,
	mime: contrato_documentos.mime,
	versao: contrato_documentos.versao,
	criado_em: contrato_documentos.criado_em,
	categoria: contrato_documentos.categoria,
};

/** Contrato ativo, como as respostas o expõem. */
export type Contrato = NonNullable<Awaited<ReturnType<typeof buscarContrato>>>;

/**
 * Contrato ativo (não excluído).
 *
 * @param banco - Conexão ou transação.
 * @param id - Id do contrato.
 * @param travar - Trava a linha até o fim da transação.
 *
 * @returns O contrato, ou `undefined`.
 */
export async function buscarContrato(banco: Banco, id: string, travar = false) {
	const consulta = banco
		.select(colunasContrato)
		.from(contratos)
		.where(and(eq(contratos.id, id), isNull(contratos.excluido_em)));
	const [contrato] = await (travar ? consulta.for("update") : consulta);
	return contrato;
}

/**
 * Contrato ativo que ocupa um imóvel.
 *
 * @param banco - Conexão ou transação.
 * @param imovelId - Id do imóvel.
 *
 * @returns O contrato, ou `undefined`.
 */
export async function contratoDoImovel(banco: Banco, imovelId: string) {
	const [contrato] = await banco
		.select(colunasContrato)
		.from(contratos)
		.where(and(eq(contratos.imovel_id, imovelId), isNull(contratos.excluido_em)));
	return contrato;
}

/**
 * Quem criou o contrato com este id, mesmo já excluído.
 *
 * @param banco - Conexão ou transação.
 * @param id - Id do contrato.
 *
 * @returns O criador e se o contrato continua ativo, ou `undefined` quando o id está livre.
 */
export async function origemDoContrato(banco: Banco, id: string) {
	const [contrato] = await banco
		.select({ criado_por: contratos.criado_por, excluido_em: contratos.excluido_em })
		.from(contratos)
		.where(eq(contratos.id, id));
	return contrato && { criado_por: contrato.criado_por, ativo: contrato.excluido_em === null };
}

/**
 * Contratos ativos, os atualizados por último primeiro (até 500).
 *
 * @param banco - Conexão.
 * @param filtro - Recorte da lista.
 * @param filtro.modalidade - Só desta modalidade.
 * @param filtro.criadoPor - Só os criados por este usuário (corretor).
 *
 * @returns Os contratos.
 */
export function listarContratos(banco: Banco, filtro: { modalidade?: string; criadoPor?: string }) {
	return banco
		.select(colunasContrato)
		.from(contratos)
		.where(
			and(
				isNull(contratos.excluido_em),
				filtro.modalidade ?
					sql`${contratos.dados}->>'modalidade' = ${filtro.modalidade}`
				:	undefined,
				filtro.criadoPor ? eq(contratos.criado_por, filtro.criadoPor) : undefined,
			),
		)
		.orderBy(desc(contratos.atualizado_em), contratos.id)
		.limit(500);
}

/**
 * Arquivo atual de um contrato: o mais recente da versão atual; num contrato externo, também os
 * de versões anteriores.
 *
 * @param banco - Conexão.
 * @param contrato - Contrato.
 * @param contrato.id - Id.
 * @param contrato.versao - Versão atual.
 * @param externo - Se a versão atual é de contrato externo.
 *
 * @returns Os metadados do arquivo, ou `null`.
 */
export async function documentoAtual(
	banco: Banco,
	contrato: { id: string; versao: number },
	externo: boolean,
) {
	const [arquivo] = await banco
		.select(colunasDocumento)
		.from(contrato_documentos)
		.where(
			and(
				eq(contrato_documentos.contrato_id, contrato.id),
				eq(contrato_documentos.categoria, "contrato"),
				or(
					eq(contrato_documentos.versao, contrato.versao),
					externo ? lte(contrato_documentos.versao, contrato.versao) : undefined,
				),
			),
		)
		.orderBy(desc(contrato_documentos.criado_em), desc(contrato_documentos.id))
		.limit(1);
	return arquivo ?? null;
}

/**
 * Arquivos anexados ao contrato, os mais recentes primeiro.
 *
 * @param banco - Conexão.
 * @param contratoId - Id do contrato.
 *
 * @returns Os metadados dos arquivos.
 */
export function listarDocumentos(banco: Banco, contratoId: string) {
	return banco
		.select(colunasDocumento)
		.from(contrato_documentos)
		.where(eq(contrato_documentos.contrato_id, contratoId))
		.orderBy(desc(contrato_documentos.criado_em), desc(contrato_documentos.id));
}

/**
 * Histórico de versões do contrato, a mais recente primeiro.
 *
 * @param banco - Conexão.
 * @param contratoId - Id do contrato.
 *
 * @returns Versão, data e se era externa.
 */
export function listarVersoes(banco: Banco, contratoId: string) {
	return banco
		.select({
			versao: contrato_versoes.versao,
			criado_em: contrato_versoes.criado_em,
			externo: sql<boolean>`coalesce((${contrato_versoes.dados}->>'externo')::boolean, false)`,
		})
		.from(contrato_versoes)
		.where(eq(contrato_versoes.contrato_id, contratoId))
		.orderBy(desc(contrato_versoes.versao));
}

/**
 * Dados gravados numa versão.
 *
 * @param banco - Conexão.
 * @param contratoId - Id do contrato.
 * @param versao - Número da versão.
 *
 * @returns Os dados, ou `undefined`.
 */
export async function dadosDaVersao(banco: Banco, contratoId: string, versao: number) {
	const [linha] = await banco
		.select({ dados: contrato_versoes.dados })
		.from(contrato_versoes)
		.where(and(eq(contrato_versoes.contrato_id, contratoId), eq(contrato_versoes.versao, versao)));
	return linha?.dados;
}

/**
 * Cria o contrato (versão 1).
 *
 * @param banco - Transação.
 * @param novo - Campos do contrato.
 *
 * @returns O contrato criado.
 */
export async function inserirContrato(
	banco: Banco,
	novo: Pick<typeof contratos.$inferInsert, "id" | "criado_por" | "imovel_id" | "titulo" | "dados">,
) {
	const [criado] = await banco.insert(contratos).values(novo).returning(colunasContrato);
	if (!criado) throw new Error("Contrato não gravado.");
	return criado;
}

/**
 * Grava uma versão nova sobre o contrato existente.
 *
 * @param banco - Transação.
 * @param id - Id do contrato.
 * @param campos - Campos que mudam.
 *
 * @returns O contrato atualizado.
 */
export async function atualizarContrato(
	banco: Banco,
	id: string,
	campos: Pick<typeof contratos.$inferInsert, "imovel_id" | "titulo" | "dados">,
) {
	const [atualizado] = await banco
		.update(contratos)
		.set({ ...campos, versao: sql`${contratos.versao} + 1`, atualizado_em: sql`now()` })
		.where(eq(contratos.id, id))
		.returning(colunasContrato);
	if (!atualizado) throw new Error("Contrato não gravado.");
	return atualizado;
}

/**
 * Guarda a cópia completa de uma versão.
 *
 * @param banco - Transação.
 * @param versao - Linha de `contrato_versoes`.
 */
export async function inserirVersao(banco: Banco, versao: typeof contrato_versoes.$inferInsert) {
	await banco.insert(contrato_versoes).values(versao);
}

/**
 * Marca o contrato como excluído; versões e anexos ficam.
 *
 * @param banco - Transação.
 * @param id - Id do contrato.
 * @param usuarioId - Quem excluiu.
 */
export async function marcarExcluido(banco: Banco, id: string, usuarioId: string) {
	await banco
		.update(contratos)
		.set({ excluido_em: sql`now()`, excluido_por: usuarioId })
		.where(eq(contratos.id, id));
}

/**
 * Quantos arquivos o contrato tem.
 *
 * @param banco - Transação.
 * @param contratoId - Id do contrato.
 *
 * @returns O total.
 */
export async function contarDocumentos(banco: Banco, contratoId: string) {
	const [linha] = await banco
		.select({ total: count() })
		.from(contrato_documentos)
		.where(eq(contrato_documentos.contrato_id, contratoId));
	return linha?.total ?? 0;
}

/**
 * Anexa um arquivo à versão indicada.
 *
 * @param banco - Transação.
 * @param arquivo - Linha de `contrato_documentos`.
 *
 * @returns Id, nome e versão do anexo.
 */
export async function inserirDocumento(
	banco: Banco,
	arquivo: typeof contrato_documentos.$inferInsert,
) {
	const [criado] = await banco.insert(contrato_documentos).values(arquivo).returning({
		id: contrato_documentos.id,
		nome: contrato_documentos.nome,
		versao: contrato_documentos.versao,
	});
	return criado;
}

/**
 * Documento do contrato com o objeto que guarda o conteúdo.
 *
 * @param banco - Conexão.
 * @param contratoId - Id do contrato.
 * @param documentoId - Id do arquivo.
 *
 * @returns Nome, tipo e objeto, ou `undefined`.
 */
export async function lerDocumento(banco: Banco, contratoId: string, documentoId: string) {
	const [arquivo] = await banco
		.select({
			nome: contrato_documentos.nome,
			mime: contrato_documentos.mime,
			objeto_id: contrato_documentos.objeto_id,
		})
		.from(contrato_documentos)
		.where(
			and(eq(contrato_documentos.contrato_id, contratoId), eq(contrato_documentos.id, documentoId)),
		);
	return arquivo;
}

/** Colunas da configuração padrão que as respostas expõem. */
const colunasConfiguracao = {
	dados: contrato_configuracao.dados,
	versao: contrato_configuracao.versao,
	atualizado_em: contrato_configuracao.atualizado_em,
};

/**
 * Configuração padrão dos contratos (linha única).
 *
 * @param banco - Conexão.
 *
 * @returns A configuração, ou `undefined` num banco sem os dados iniciais.
 */
export async function lerConfiguracao(banco: Banco) {
	const [configuracao] = await banco
		.select(colunasConfiguracao)
		.from(contrato_configuracao)
		.where(eq(contrato_configuracao.id, 1));
	return configuracao;
}

/**
 * Grava a configuração se ninguém a alterou desde a versão informada.
 *
 * @param banco - Conexão.
 * @param dados - Configuração validada.
 * @param usuarioId - Quem alterou.
 * @param versao - Versão que o editor viu.
 *
 * @returns A configuração gravada, ou `undefined` quando a versão estava desatualizada.
 */
export async function gravarConfiguracao(
	banco: Banco,
	dados: AgreementSettingsData,
	usuarioId: string,
	versao: number,
) {
	const [gravada] = await banco
		.update(contrato_configuracao)
		.set({
			dados,
			versao: sql`${contrato_configuracao.versao} + 1`,
			atualizado_em: sql`now()`,
			atualizado_por: usuarioId,
		})
		.where(and(eq(contrato_configuracao.id, 1), eq(contrato_configuracao.versao, versao)))
		.returning(colunasConfiguracao);
	return gravada;
}

/**
 * Imóvel do contrato como a lista mostra: endereço, foto de capa e tipo.
 *
 * @param banco - Conexão.
 * @param imovelId - Id do imóvel.
 *
 * @returns O resumo, ou `undefined`.
 */
export async function resumoDoImovel(banco: Banco, imovelId: string) {
	const [imovel] = await banco
		.select({
			id: imoveis.id,
			endereco: sql<string>`concat_ws(', ', nullif(${imoveis.logradouro}, ''), nullif(${imoveis.numero}, ''), nullif(${imoveis.complemento}, ''), nullif(${imoveis.bairro}, ''), nullif(${imoveis.cidade}, ''), nullif(${imoveis.estado}, ''))`,
			foto: sql<
				string | null
			>`(SELECT f.url FROM imovel_fotos f WHERE f.imovel_id = imoveis.id ORDER BY f.is_capa DESC, f.ordem LIMIT 1)`,
			uso: imoveis.tipo_imovel,
		})
		.from(imoveis)
		.where(eq(imoveis.id, imovelId));
	return imovel;
}

/**
 * Regras de imóveis próprios (linha única).
 *
 * @param banco - Conexão ou transação.
 * @param travar - Trava a linha até o fim da transação.
 *
 * @returns Versão e regras, ou `undefined` num banco sem os dados iniciais.
 */
export async function lerRegrasProprios(banco: Banco, travar = false) {
	const consulta = banco
		.select({ versao: imoveis_proprios_config.versao, regras: imoveis_proprios_config.regras })
		.from(imoveis_proprios_config)
		.where(eq(imoveis_proprios_config.id, 1));
	const [configuracao] = await (travar ? consulta.for("update") : consulta);
	return configuracao;
}

/**
 * Grava as regras de imóveis próprios numa versão nova.
 *
 * @param banco - Transação.
 * @param regras - Regras validadas.
 * @param usuarioId - Quem alterou.
 */
export async function gravarRegrasProprios(
	banco: Banco,
	regras: OwnedPropertyData["regras"],
	usuarioId: string,
) {
	await banco
		.update(imoveis_proprios_config)
		.set({
			regras,
			versao: sql`${imoveis_proprios_config.versao} + 1`,
			atualizado_por: usuarioId,
			atualizado_em: sql`now()`,
		})
		.where(eq(imoveis_proprios_config.id, 1));
}

/**
 * Contatos com os imóveis de que são proprietários: endereço, foto de capa e os inquilinos dos
 * contratos de locação e temporada ativos.
 *
 * @param banco - Conexão ou transação.
 *
 * @returns Os contatos, por nome.
 */
export async function proprietariosComImoveis(banco: Banco) {
	const resultado = await banco.execute<{
		id: string;
		nome: string;
		imoveis: OwnedPropertyData["proprietarios"][number]["imoveis"];
	}>(sql`
		SELECT c.id, c.nome, COALESCE(jsonb_agg(jsonb_build_object(
			'id', i.id,
			'endereco', concat_ws(', ', nullif(i.logradouro, ''), nullif(i.numero, ''), nullif(i.complemento, ''), nullif(i.bairro, ''), nullif(i.cidade, ''), nullif(i.estado, '')),
			'foto', (SELECT f.url FROM imovel_fotos f WHERE f.imovel_id = i.id ORDER BY f.is_capa DESC, f.ordem, f.id LIMIT 1),
			'inquilinos', COALESCE((
				SELECT jsonb_agg(parte->>'nome')
				FROM contratos ct CROSS JOIN LATERAL jsonb_array_elements(COALESCE(ct.dados->'locatarios', '[]'::jsonb)) parte
				WHERE ct.imovel_id = i.id AND ct.excluido_em IS NULL AND ct.dados->>'modalidade' IN ('locacao', 'temporada')
			), '[]'::jsonb)
		) ORDER BY i.logradouro) FILTER (WHERE i.id IS NOT NULL), '[]'::jsonb) AS imoveis
		FROM contatos c
		LEFT JOIN imovel_proprietarios p ON p.contato_id = c.id
		LEFT JOIN imoveis i ON i.id = p.imovel_id
		GROUP BY c.id, c.nome
		ORDER BY c.nome
	`);
	return resultado.rows;
}

/**
 * Remove somente o arquivo pertencente ao contrato informado.
 *
 * @param banco - Conexão da transação.
 * @param contratoId - Contrato proprietário.
 * @param documentoId - Arquivo a remover.
 *
 * @returns O objeto do documento removido, ou `undefined`.
 */
export async function excluirDocumento(banco: Banco, contratoId: string, documentoId: string) {
	const [removido] = await banco
		.delete(contrato_documentos)
		.where(
			and(eq(contrato_documentos.contrato_id, contratoId), eq(contrato_documentos.id, documentoId)),
		)
		.returning({ objeto_id: contrato_documentos.objeto_id });
	return removido?.objeto_id;
}
