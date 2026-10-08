const transacao = require("../db/transacao");
const { gestao } = require("../services/acessoImoveis");
const { validarDadosImovel, validarValoresFinalidade } = require("../validacoes/imovel");
const { enderecoObrigatorio } = require("../services/complementosImovel");
const { validarCaracteristicas, salvarCaracteristicas } = require("../services/caracteristicas");
const { randomBytes } = require("node:crypto");
async function reabrir(req, res, next) {
	try {
		const resultado = await transacao(async (client) => {
			const evento = (
				await client.query("SELECT * FROM arquivo_eventos WHERE id=$1 FOR UPDATE", [req.params.id])
			).rows[0];
			if (!evento || (!gestao(req.usuario) && evento.criado_por !== req.usuario.id))
				return { status: 404, mensagem: "Registro não encontrado." };
			const vinculado = evento.reaberto_imovel_id || evento.imovel_id;
			if (vinculado) {
				const i = (await client.query("SELECT * FROM imoveis WHERE id=$1 FOR UPDATE", [vinculado]))
					.rows[0];
				if (!i || (!gestao(req.usuario) && i.criado_por !== req.usuario.id))
					return {
						status: 403,
						mensagem: "Somente a gestão ou o responsável pelo imóvel pode reabri-lo.",
					};
				if (req.body?.dados)
					return {
						status: 409,
						mensagem: "Este registro já possui cadastro vinculado. Abra a ficha para editar.",
					};
				if (!["disponivel", "reservado"].includes(i.status) || i.ativo === false)
					await client.query(
						"UPDATE imoveis SET status='disponivel',ativo=TRUE,publicado_site=FALSE,publicar_portais=FALSE WHERE id=$1",
						[i.id],
					);
				await client.query(
					"UPDATE arquivo_eventos SET reaberto_imovel_id=$2,reaberto_em=now() WHERE id=$1",
					[evento.id, i.id],
				);
				return { dados: { id: i.id } };
			}
			const v = validarDadosImovel(req.body?.dados, false),
				d = v.dados;
			const erros = [...v.erros, ...validarValoresFinalidade(d), ...enderecoObrigatorio(d)];
			erros.push(
				...(await validarCaracteristicas(client, d.caracteristicas || [], d)),
				...(await require("../services/contatosVinculados").validar(
					client,
					d.dados_complementares,
					req.usuario,
				)),
				...(await require("../services/complementosImovel").validarVinculos(
					client,
					d.dados_complementares,
				)),
			);
			if (erros.length) return { status: 400, erros, mensagem: erros.join(" ") };
			const { fotos: novasFotos, caracteristicas = [], ...campos } = d;
			const fotos =
				novasFotos || (evento.dados.fotos || []).map((f) => (typeof f === "string" ? f : f.url));
			Object.assign(campos, {
				status: "disponivel",
				ativo: true,
				publicado_site: false,
				publicar_portais: false,
				destaque: false,
				criado_por: req.usuario.id,
				codigo_referencia: `IMV-${randomBytes(8).toString("hex").toUpperCase()}`,
			});
			const colunas = Object.keys(campos);
			const i = (
				await client.query(
					`INSERT INTO imoveis(${colunas.join(",")}) VALUES(${colunas.map((_, n) => "$" + (n + 1)).join(",")}) RETURNING id`,
					Object.values(campos),
				)
			).rows[0];
			for (let n = 0; n < fotos.length; n++)
				await client.query(
					"INSERT INTO imovel_fotos(imovel_id,url,ordem,is_capa) VALUES($1,$2,$3,$4)",
					[i.id, fotos[n], n, n === 0],
				);
			await salvarCaracteristicas(client, i.id, caracteristicas);
			await require("../services/contatosVinculados").salvar(client, i.id, d.dados_complementares);
			await client.query(
				"UPDATE arquivo_eventos SET reaberto_imovel_id=$2,reaberto_em=now() WHERE id=$1",
				[evento.id, i.id],
			);
			return { dados: i };
		});
		res.status(resultado.status || 200).json({ sucesso: !resultado.status, ...resultado });
	} catch (e) {
		next(e);
	}
}
module.exports = { reabrir };
