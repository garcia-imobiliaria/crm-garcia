const { CAMPOS } = require("../validacoes/imovel");
const gestao = (usuario) => ["administrador", "gerente"].includes(usuario.perfil);
const podeVer = (usuario, imovel) =>
	usuario.perfil !== "corretor" || imovel.criado_por === usuario.id || imovel.visivel_corretores;
function filtrarConsulta(where, valores, usuario) {
	if (usuario.perfil !== "corretor") return where;
	valores.push(usuario.id);
	return `${where} ${where ? "AND" : "WHERE"} (i.criado_por=$${valores.length} OR i.visivel_corretores=TRUE)`;
}
function apresentar(imovel, usuario) {
	imovel = { ...imovel };
	if (!gestao(usuario) && imovel.criado_por !== usuario.id && imovel.dados_complementares)
		imovel.dados_complementares = Object.fromEntries(
			Object.entries(imovel.dados_complementares).filter(
				([k]) => !require("./complementosImovel").PRIVADOS.includes(k),
			),
		);
	if (usuario.perfil !== "marketing") return imovel;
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
		...CAMPOS.filter((c) => !internos.includes(c)),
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
	return Object.fromEntries(Object.entries(imovel).filter(([chave]) => permitidos.includes(chave)));
}
module.exports = { gestao, podeVer, filtrarConsulta, apresentar };
