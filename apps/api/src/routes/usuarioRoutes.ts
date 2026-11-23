// src/routes/usuarioRoutes.js
import express from "express";

import { configLogin } from "@crm/domain/src/usuarios/configLogin";

import * as recuperacao from "../controllers/recuperacaoController";
import { criarUsuario, login } from "../controllers/usuarioController";
import autenticar from "../middlewares/autenticar";
import autorizar from "../middlewares/autorizar";
import criarLimitador from "../middlewares/limitarLogin";

const router = express.Router();

router.post("/usuarios", autenticar, autorizar("administrador"), criarUsuario);
router.post("/login", criarLimitador(), login);
router.get("/login/config", (req, res) => res.json({ sucesso: true, dados: configLogin() }));
router.post("/esqueci-senha", criarLimitador({ max: 5 }), recuperacao.solicitar);
router.post("/redefinir-senha", criarLimitador({ max: 10 }), recuperacao.redefinir);
router.get("/me", autenticar, (req, res) => res.json({ sucesso: true, dados: req.usuario }));

export default router;
