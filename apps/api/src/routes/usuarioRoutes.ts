// src/routes/usuarioRoutes.js
const express = require("express");
const router = express.Router();

const { criarUsuario, login } = require("../controllers/usuarioController");
const autenticar = require("../middlewares/autenticar");
const autorizar = require("../middlewares/autorizar");
const criarLimitador = require("../middlewares/limitarLogin");
const { configLogin } = require("../services/configLogin");
const recuperacao = require("../controllers/recuperacaoController");

router.post("/usuarios", autenticar, autorizar("administrador"), criarUsuario);
router.post("/login", criarLimitador(), login);
router.get("/login/config", (req, res) => res.json({ sucesso: true, dados: configLogin() }));
router.post("/esqueci-senha", criarLimitador({ max: 5 }), recuperacao.solicitar);
router.post("/redefinir-senha", criarLimitador({ max: 10 }), recuperacao.redefinir);
router.get("/me", autenticar, (req, res) => res.json({ sucesso: true, dados: req.usuario }));

module.exports = router;
