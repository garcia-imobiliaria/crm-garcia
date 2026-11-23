import express from "express";

import * as dados from "@crm/domain/mapeamento/repositorio";
import { negociar } from "@crm/domain/mapeamento/servico";
import { gravacaoArea } from "@crm/shared";

import { tratarErroDominio } from "../controllers/erros";
import autorizar from "../middlewares/autorizar";
import validarId from "../middlewares/validarId";

const router = express.Router();
router.use(autorizar("administrador", "gerente", "corretor"));
router.post("/street-view", async (_req, res) => {
	const reserva = await dados.reservarVistaRua();
	if (!reserva) {
		res.status(429).json({ mensagem: "Limite mensal de 5.000 aberturas atingido." });
		return;
	}
	res.json(reserva);
});
router.get("/street-view", autorizar("administrador"), async (_req, res) =>
	res.json(await dados.avisosVistaRua()),
);
router.put("/pins/:id", validarId, async (req, res) => {
	const nome = req.body?.nome;
	if (typeof nome !== "string" || !nome.trim() || nome.length > 200) {
		res.status(400).json({ mensagem: "Informe um nome de até 200 caracteres." });
		return;
	}
	if (!(await dados.alterarPin(req.usuario!, String(req.params.id), nome.trim()))) {
		res.status(404).json({ mensagem: "Pin indisponível para edição." });
		return;
	}
	res.json({ sucesso: true });
});
router.delete("/pins/:id", validarId, async (req, res) => {
	if (req.body?.confirmar !== true) {
		res.status(400).json({ mensagem: "Confirme a exclusão." });
		return;
	}
	if (!(await dados.excluirPin(req.usuario!, String(req.params.id)))) {
		res.status(404).json({ mensagem: "Pin indisponível para exclusão." });
		return;
	}
	res.status(204).end();
});
router.get("/pins", async (req, res) => res.json({ dados: await dados.listarPins(req.usuario!) }));
router.post("/pins", async (req, res) => {
	const { nome, ponto } = req.body ?? {};
	if (
		typeof nome !== "string" ||
		!nome.trim() ||
		nome.length > 200 ||
		!Array.isArray(ponto) ||
		ponto.length !== 2 ||
		!ponto.every(Number.isFinite) ||
		Math.abs(ponto[0]) > 180 ||
		Math.abs(ponto[1]) > 90
	) {
		res.status(400).json({ sucesso: false, mensagem: "Dados inválidos." });
		return;
	}
	await dados.criarPin(req.usuario!, nome.trim(), [ponto[0], ponto[1]]);
	res.status(201).json({ sucesso: true });
});
router.get("/equipe", async (req, res) => res.json(await dados.equipe(req.usuario!)));
router.delete("/:id", validarId, async (req, res) => {
	if (req.body?.confirmar !== true || !Number.isInteger(req.body.versao)) {
		res.status(400).json({ sucesso: false, mensagem: "Dados inválidos." });
		return;
	}
	res.sendStatus(
		(await dados.excluirArea(req.usuario!, String(req.params.id), req.body.versao)) ? 204 : 409,
	);
});
router.get("/", async (req, res) => {
	res.json({ dados: await dados.areas(req.usuario!) });
});
router.post(
	"/:id/venda",
	autorizar("administrador", "gerente"),
	validarId,
	async (req, res, next) => {
		try {
			res.json(await negociar(req.usuario!, String(req.params.id), req.body));
		} catch (erro) {
			tratarErroDominio(erro, res, next);
		}
	},
);
router.get("/:id/historico", validarId, async (req, res) => {
	res.json({ dados: await dados.historico(req.usuario!, String(req.params.id)) });
});
router.get("/:id/imoveis", validarId, async (req, res) => {
	res.json({ dados: await dados.opcoes(req.usuario!, String(req.params.id)) });
});
router.put("/:id/imoveis", validarId, async (req, res, next) => {
	const { imovel, incluir } = req.body ?? {};
	if (
		typeof imovel !== "string" ||
		!/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(imovel) ||
		typeof incluir !== "boolean"
	) {
		res.status(400).json({ sucesso: false, mensagem: "Dados inválidos." });
		return;
	}
	try {
		const ok = await dados.vincular(req.usuario!, String(req.params.id), imovel, incluir);
		res.sendStatus(ok ? 204 : 403);
	} catch (erro) {
		tratarErroDominio(erro, res, next);
	}
});
router.post("/", async (req, res, next) => {
	const entrada = gravacaoArea.safeParse(req.body);
	if (!entrada.success) {
		res.status(400).json({ sucesso: false, mensagem: "Revise os dados e o contorno da área." });
		return;
	}
	try {
		const versao = await dados.salvar(req.usuario!, entrada.data);
		if (!versao) {
			res.status(409).json({
				sucesso: false,
				mensagem: "Área indisponível para esta alteração. Recarregue a ficha.",
			});
			return;
		}
		res.json({ versao });
	} catch (erro) {
		tratarErroDominio(erro, res, next);
	}
});
export default router;
