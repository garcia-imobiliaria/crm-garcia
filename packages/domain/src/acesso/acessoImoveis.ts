import * as complementosImovel from "../imoveis/complementosImovel";
import { CAMPOS } from "../imoveis/validacaoImovel";

import type { Imovel, Usuario } from "../comum/tipos";

/** Perfis com visão total do acervo. */
const gestao = (usuario: Pick<Usuario, "perfil">): boolean =>
	["administrador", "gerente"].includes(usuario.perfil);
const podeVer = (
	usuario: Usuario,
	imovel: Pick<Imovel, "criado_por" | "visivel_corretores">,
): boolean =>
	usuario.perfil !== "corretor" || imovel.criado_por === usuario.id || imovel.visivel_corretores;

/** Restringe a consulta de imóveis ao que o corretor pode ver; acrescenta o id a `valores`. */
function filtrarConsulta(where: string, valores: unknown[], usuario: Usuario): string {
	if (usuario.perfil !== "corretor") return where;
	valores.push(usuario.id);
	return `${where} ${where ? "AND" : "WHERE"} (i.criado_por=$${valores.length} OR i.visivel_corretores=TRUE)`;
}

/** Remove do imóvel o que o perfil do usuário não deve ver. */
function apresentar<T extends Partial<Imovel>>(original: T, usuario: Usuario): Partial<T> {
	const imovel: Partial<Imovel> = { ...original };
	if (!gestao(usuario) && imovel.criado_por !== usuario.id && imovel.dados_complementares)
		imovel.dados_complementares = Object.fromEntries(
			Object.entries(imovel.dados_complementares).filter(
				([chave]) => !complementosImovel.PRIVADOS.includes(chave),
			),
		);
	if (usuario.perfil !== "marketing") return imovel as Partial<T>;
	const internos = [
		"logradouro",
		"numero",
		"complemento",
		"cep",
		"latitude",
		"longitude",
		"numero_apartamento",
		"andar",
	];
	const permitidos = [
		...CAMPOS.filter((campo) => !internos.includes(campo)),
		"id",
		"codigo_referencia",
		"foto_capa",
		"fotos",
		"caracteristicas",
		"caracteristicas_detalhes",
		"ativo",
		"qualidade",
		"comparacoes",
		"qualidade_documental",
	];
	return Object.fromEntries(
		Object.entries(imovel).filter(([chave]) => permitidos.includes(chave)),
	) as Partial<T>;
}
export { gestao, podeVer, filtrarConsulta, apresentar };
