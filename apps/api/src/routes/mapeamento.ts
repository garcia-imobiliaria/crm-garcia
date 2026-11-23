import express from "express";

import * as mapeamento from "../controllers/mapeamentoController";
import autorizar from "../middlewares/autorizar";
import validarId from "../middlewares/validarId";

const router = express.Router();
router.use(autorizar("administrador", "gerente", "corretor"));
router.post("/street-view", mapeamento.reservarVistaRua);
router.get("/street-view", autorizar("administrador"), mapeamento.avisosVistaRua);
router.get("/pins", mapeamento.listarPins);
router.post("/pins", mapeamento.criarPin);
router.put("/pins/:id", validarId, mapeamento.alterarPin);
router.delete("/pins/:id", validarId, mapeamento.excluirPin);
router.get("/equipe", mapeamento.equipe);
router.get("/", mapeamento.listarAreas);
router.post("/", mapeamento.salvarArea);
router.delete("/:id", validarId, mapeamento.excluirArea);
router.post("/:id/venda", autorizar("administrador", "gerente"), validarId, mapeamento.venderArea);
router.get("/:id/historico", validarId, mapeamento.historico);
router.get("/:id/imoveis", validarId, mapeamento.opcoesImoveis);
router.put("/:id/imoveis", validarId, mapeamento.vincularImovel);
export default router;
