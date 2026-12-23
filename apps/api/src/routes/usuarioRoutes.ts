// src/routes/usuarioRoutes.js
import express from "express";

import { configLogin } from "@crm/domain/src/usuarios/configLogin";

import * as recuperacao from "../controllers/recuperacaoController";
import {
	alterarUsuario,
	cancelarConvite,
	criarUsuario,
	enviarNovaSenha,
	listarUsuarios,
	login,
	reenviarConvite,
} from "../controllers/usuarioController";
import autenticar from "../middlewares/autenticar";
import criarLimitador from "../middlewares/limitarLogin";
import validarId from "../middlewares/validarId";

const router = express.Router();

router.get("/usuarios", autenticar, listarUsuarios);
router.post("/usuarios", autenticar, criarUsuario);
router.put("/usuarios/:id", autenticar, validarId, alterarUsuario);
router.post("/usuarios/:id/convite", autenticar, validarId, reenviarConvite);
router.delete("/usuarios/:id/convite", autenticar, validarId, cancelarConvite);
router.post("/usuarios/:id/nova-senha", autenticar, validarId, enviarNovaSenha);
router.post("/login", criarLimitador(), login);
router.get("/login/config", (req, res) => res.json({ sucesso: true, dados: configLogin() }));
router.post("/esqueci-senha", criarLimitador({ max: 5 }), recuperacao.solicitar);
router.post("/redefinir-senha", criarLimitador({ max: 10 }), recuperacao.redefinir);
router.get("/me", autenticar, (req, res) => res.json({ sucesso: true, dados: req.usuario }));

export default router;
