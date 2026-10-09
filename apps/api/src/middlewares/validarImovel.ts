const { validarDadosImovel, validarValoresFinalidade } = require("../validacoes/imovel");
module.exports = (req, res, next) => {
	const parcial = req.method === "PUT";
	const { dados, erros } = validarDadosImovel(req.body, parcial);
	if (!parcial)
		erros.push(
			...validarValoresFinalidade(dados),
			...require("../services/complementosImovel").enderecoObrigatorio(dados),
		);
	if (dados.destaque === true)
		erros.push("Destaque indisponível: a cota do integrador ainda não foi conectada.");
	if (erros.length) return res.status(400).json({ sucesso: false, erros });
	req.body = dados;
	next();
};
