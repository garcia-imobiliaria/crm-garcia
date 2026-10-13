import type { Usuario } from "../tipos";
import { gestao } from "./acessoImoveis";

/**
 * Predicado SQL dos contatos que o usuário pode ver (corretor só enxerga os ligados aos seus imóveis).
 *
 * @param usuario - Usuário autenticado.
 * @param alias - Apelido da tabela `contatos` na consulta.
 * @param parametro - Marcador do parâmetro com o id do usuário.
 *
 * @returns Condição SQL; `TRUE` para a gestão.
 */
function filtro(usuario: Usuario, alias = "c", parametro = "$1"): string {
	return gestao(usuario)
		? "TRUE"
		: `(${alias}.criado_por=${parametro} OR EXISTS(SELECT 1 FROM imovel_proprietarios ip JOIN imoveis i ON i.id=ip.imovel_id WHERE ip.contato_id=${alias}.id AND i.criado_por=${parametro}) OR EXISTS(SELECT 1 FROM imoveis i WHERE i.criado_por=${parametro} AND (i.dados_complementares->>'captador_contato_id'=${alias}.id::text OR i.dados_complementares->'corretores' ? ${alias}.id::text)) OR EXISTS(SELECT 1 FROM contato_imoveis ci JOIN imoveis i ON i.id=ci.imovel_id WHERE ci.contato_id=${alias}.id AND i.criado_por=${parametro}))`;
}
export { filtro };
