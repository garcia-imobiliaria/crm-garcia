const { gestao } = require("./acessoImoveis");
function filtro(usuario, alias = "c", parametro = "$1") {
	return gestao(usuario)
		? "TRUE"
		: `(${alias}.criado_por=${parametro} OR EXISTS(SELECT 1 FROM imovel_proprietarios ip JOIN imoveis i ON i.id=ip.imovel_id WHERE ip.contato_id=${alias}.id AND i.criado_por=${parametro}) OR EXISTS(SELECT 1 FROM imoveis i WHERE i.criado_por=${parametro} AND (i.dados_complementares->>'proprietario_id'=${alias}.id::text OR i.dados_complementares->>'captador_contato_id'=${alias}.id::text OR i.dados_complementares->'corretores' ? ${alias}.id::text)) OR EXISTS(SELECT 1 FROM contato_imoveis ci JOIN imoveis i ON i.id=ci.imovel_id WHERE ci.contato_id=${alias}.id AND i.criado_por=${parametro}))`;
}
module.exports = { filtro };
