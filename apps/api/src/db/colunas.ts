// Colunas lidas por inteiro em consultas que devolvem a linha toda. Nomear as colunas mantém o
// formato das respostas explícito: uma coluna nova só aparece quando entra nesta lista.
// Acompanham as migrações em packages/database/migrations.

/** Todas as colunas de `imoveis`, na ordem da tabela (tipo `Imovel`). */
export const COLUNAS_IMOVEL = [
	"id",
	"codigo_referencia",
	"titulo",
	"descricao",
	"tipo_imovel",
	"finalidade",
	"status",
	"cep",
	"logradouro",
	"numero",
	"complemento",
	"bairro",
	"cidade",
	"estado",
	"latitude",
	"longitude",
	"valor_venda",
	"valor_aluguel",
	"valor_condominio",
	"valor_iptu",
	"area_util",
	"area_total",
	"quartos",
	"suites",
	"banheiros",
	"vagas_garagem",
	"mobiliado",
	"aceita_pet",
	"ano_construcao",
	"publicado_site",
	"destaque",
	"slug",
	"criado_por",
	"criado_em",
	"atualizado_em",
	"imobzi_id",
	"ativo",
	"situacao",
	"exclusividade",
	"tem_placa",
	"privado",
	"codigo_alternativo",
	"quadra_bloco",
	"area_terreno",
	"andares",
	"elevadores",
	"nome_condominio",
	"medida_frente",
	"medida_fundo",
	"medida_direita",
	"medida_esquerda",
	"medida_raio",
	"unidade_medida_terreno",
	"parcelas_iptu",
	"titulo_site",
	"meta_descricao_site",
	"mostrar_valor_site",
	"link_anuncio_externo",
	"em_condominio",
	"valor_temporada",
	"visivel_corretores",
	"numero_apartamento",
	"andar",
	"exclusividade_captacao",
	"exclusividade_venda",
	"publicar_portais",
	"dados_complementares",
].join(",");

/** Colunas de `arquivo_eventos` (contrato `archiveEventRecord`). */
export const COLUNAS_ARQUIVO_EVENTO =
	"id,imovel_id,dados,data_evento,origem,criado_por,comissao,reaberto_imovel_id,reaberto_em,criado_em,atualizado_em";

/** Colunas de `caracteristicas`. */
export const COLUNAS_CARACTERISTICA = "codigo,nome,categoria,grupo,grupos_tipo,ordem,ativo";

/** Colunas de `solicitacoes_edicao`. */
export const COLUNAS_SOLICITACAO_EDICAO =
	"id,imovel_id,titulo_imovel,solicitado_por,alteracoes,base,status,criado_em,revisado_por,revisado_em";

/** Colunas de `solicitacoes_exclusao`. */
export const COLUNAS_SOLICITACAO_EXCLUSAO =
	"id,imovel_id,codigo_referencia,titulo_imovel,solicitado_por,motivo,status,revisado_por,revisado_em,criado_em";
