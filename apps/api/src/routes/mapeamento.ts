import express from "express";

import * as dados from "@crm/domain/mapeamento/repositorio";
import { gravacaoArea } from "@crm/shared";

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
		res.sendStatus(400);
		return;
	}
	await dados.criarPin(req.usuario!, nome.trim(), [ponto[0], ponto[1]]);
	res.sendStatus(201);
});
router.get("/", async (req, res) => {
	res.json({ dados: await dados.areas(req.usuario!) });
});
router.get("/:id/historico", validarId, async (req, res) => {
	res.json({ dados: await dados.historico(req.usuario!, String(req.params.id)) });
});
router.get("/:id/imoveis", validarId, async (req, res) => {
	res.json({ dados: await dados.opcoes(req.usuario!, String(req.params.id)) });
});
router.put("/:id/imoveis", validarId, async (req, res) => {
	const { imovel, incluir } = req.body ?? {};
	if (
		typeof imovel !== "string" ||
		!/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(imovel) ||
		typeof incluir !== "boolean"
	) {
		res.sendStatus(400);
		return;
	}
	const ok = await dados.vincular(req.usuario!, String(req.params.id), imovel, incluir);
	res.sendStatus(ok ? 204 : 403);
});
router.post("/", async (req, res) => {
	const entrada = gravacaoArea.safeParse(req.body);
	if (!entrada.success) {
		res.status(400).json({ sucesso: false, mensagem: "Revise os dados e o contorno da área." });
		return;
	}
	const versao = await dados.salvar(req.usuario!, entrada.data);
	if (!versao) {
		res.status(409).json({
			sucesso: false,
			mensagem: "Área indisponível para esta alteração. Recarregue a ficha.",
		});
		return;
	}
	res.json({ versao });
});
export default router;
