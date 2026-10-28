import { configurarProprios } from "../controllers/imoveisPropriosController";
// src/routes/imovelRoutes.js
// Endpoints usados tanto pelo Web (site/painel) quanto pelo App Mobile.

import express from "express";
const router = express.Router();

import {
	criarImovel,
	listarImoveis,
	buscarImovel,
	atualizarImovel,
	removerImovel,
} from "../controllers/imovelController";

import validarImovel from "../middlewares/validarImovel";
import autenticar from "../middlewares/autenticar";
import autorizar from "../middlewares/autorizar";
import validarId from "../middlewares/validarId";
import {
	solicitarExclusao,
	listarSolicitacoes,
	revisarSolicitacao,
} from "../controllers/exclusaoController";
import { listarCaracteristicas } from "../controllers/caracteristicaController";

router.use(autenticar);
router.post(
	"/enderecos/sugestoes",
	autorizar("administrador", "gerente", "corretor"),
	enderecoSugestoesController.buscar,
);
router.post(
	"/geocodificacao",
	autorizar("administrador", "gerente", "corretor"),
	geocodificacaoController.localizar,
);
router.get(
	"/integracoes/grupo-olx",
	autorizar("administrador", "gerente"),
	grupoOlxController.conferir,
);
router.post(
	"/imoveis/:id/fechamento",
	autorizar("administrador", "gerente"),
	validarId,
	fechamentoController.fechar,
);
import * as avancado from "../controllers/cadastroAvancadoController";
import * as contatos from "../controllers/contatoController";
import * as documentosContato from "../controllers/documentosContatoController";
import { CONTACT_DOCUMENT_TYPES, CONTACT_PHOTO_TYPES } from "@crm/shared";
const equipeContatos = autorizar("administrador", "gerente", "corretor");
router.get("/contatos/:id/foto", equipeContatos, validarId, documentosContato.lerFoto);
router.put(
	"/contatos/:id/foto",
	equipeContatos,
	validarId,
	express.raw({ type: [...CONTACT_PHOTO_TYPES], limit: "2mb" }),
	documentosContato.enviarFoto,
);
router.delete("/contatos/:id/foto", equipeContatos, validarId, documentosContato.removerFoto);
router.get("/contatos/:id/documentos", equipeContatos, validarId, documentosContato.listar);
router.post(
	"/contatos/:id/documentos",
	equipeContatos,
	validarId,
	express.raw({ type: [...CONTACT_DOCUMENT_TYPES], limit: "10mb" }),
	documentosContato.enviar,
);
router.get(
	"/contatos/:id/documentos/:documentoId",
	equipeContatos,
	validarId,
	documentosContato.ler,
);
router.delete(
	"/contatos/:id/documentos/:documentoId",
	equipeContatos,
	validarId,
	documentosContato.remover,
);
router.get("/contatos-acessos", equipeContatos, contatos.usuariosAcesso);
router.post("/contatos/:id/relacoes", equipeContatos, validarId, contatos.relacao);
router.get("/contatos/:id/conjuges", equipeContatos, validarId, contatos.conjuges);
router.get("/contatos", autorizar("administrador", "gerente", "corretor"), contatos.listar);
router.get(
	"/contatos/:id",
	autorizar("administrador", "gerente", "corretor"),
	validarId,
	contatos.detalhe,
);
router.post(
	"/contatos/:id/historico",
	autorizar("administrador", "gerente", "corretor"),
	validarId,
	contatos.historico,
);
router.post(
	"/contatos/:id/vinculos",
	autorizar("administrador", "gerente", "corretor"),
	validarId,
	contatos.vincular,
);

const gestaoContratos = autorizar("administrador", "gerente");
const equipeContratos = autorizar("administrador", "gerente", "corretor");
// As rotas fixas vêm antes das de `:id`.
router.get("/contratos/proprios", gestaoContratos, configurarProprios);
router.put("/contratos/proprios", gestaoContratos, configurarProprios);
router.get("/contratos/modelo-base", gestaoContratos, contratos.modeloBase);
router.get("/contratos/configuracao", equipeContratos, contratos.configuracao);
router.put("/contratos/configuracao", gestaoContratos, contratos.configuracao);
router.get("/contratos", equipeContratos, contratos.listar);
router.post("/contratos", equipeContratos, contratos.salvar);
router.get("/contratos/:id", equipeContratos, validarId, contratos.detalhe);
router.put("/contratos/:id", equipeContratos, validarId, contratos.salvar);
router.delete("/contratos/:id", gestaoContratos, validarId, contratos.excluir);
router.get("/contratos/:id/vistoria/:formato", gestaoContratos, validarId, contratos.vistoria);
router.get("/contratos/:id/baixar/:formato", gestaoContratos, validarId, contratos.baixar);
router.post(
	"/contratos/:id/documentos",
	equipeContratos,
	validarId,
	express.raw({ type: [...AGREEMENT_FILE_TYPES], limit: "10mb" }),
	contratos.anexar,
);
router.delete(
	"/contratos/:id/documentos/:arquivoId",
	gestaoContratos,
	validarId,
	contratos.excluirArquivo,
);
router.get("/contratos/:id/documentos/:arquivoId", gestaoContratos, validarId, contratos.arquivo);

router.get("/opcoes-cadastro", autorizar("administrador", "gerente", "corretor"), avancado.opcoes);
router.post("/contatos", autorizar("administrador", "gerente", "corretor"), contatos.salvar);
router.put(
	"/contatos/:id",
	autorizar("administrador", "gerente", "corretor"),
	validarId,
	contatos.salvar,
);
router.post(
	"/arquivo/:id/reabrir",
	autorizar("administrador", "gerente", "corretor"),
	validarId,
	arquivoReaberturaController.reabrir,
);
router.get("/arquivo", autorizar("administrador", "gerente", "corretor"), avancado.listarArquivo);
router.post("/arquivo", autorizar("administrador", "gerente", "corretor"), avancado.salvarArquivo);
router.get(
	"/arquivo/:id",
	autorizar("administrador", "gerente", "corretor"),
	validarId,
	avancado.buscarArquivo,
);
router.put(
	"/arquivo/:id",
	autorizar("administrador", "gerente", "corretor"),
	validarId,
	avancado.salvarArquivo,
);
router.post(
	"/imoveis/:id/documentos",
	autorizar("administrador", "gerente", "corretor"),
	validarId,
	express.raw({ type: "application/pdf", limit: "10mb" }),
	avancado.anexar,
);
router.get("/documentos/:id", validarId, avancado.lerDocumento);
router.delete("/documentos/:id", validarId, avancado.removerDocumento);
import * as edicoes from "../controllers/edicaoController";
router.get(
	"/solicitacoes-edicao",
	autorizar("administrador", "gerente", "corretor"),
	edicoes.listar,
);
router.post(
	"/solicitacoes-edicao/:id/revisao",
	autorizar("administrador", "gerente"),
	validarId,
	edicoes.revisar,
);
import * as fotos from "../controllers/fotoController";
router.post(
	"/imoveis/:id/fotos/remover",
	autorizar("administrador", "gerente", "corretor", "marketing"),
	validarId,
	fotos.removerLote,
);
import { LIMITE_FOTO } from "../services/arquivosLocais";
import * as geocodificacaoController from "../controllers/geocodificacaoController";
import * as enderecoSugestoesController from "../controllers/enderecoSugestoesController";
import * as contratos from "../controllers/contratoController";
import { AGREEMENT_FILE_TYPES } from "@crm/shared";
import * as grupoOlxController from "../controllers/grupoOlxController";
import * as fechamentoController from "../controllers/fechamentoController";
import * as arquivoReaberturaController from "../controllers/arquivoReaberturaController";
router.get("/arquivos/:nome", fotos.ler);
router.post(
	"/imoveis/:id/fotos",
	autorizar("administrador", "gerente", "corretor", "marketing"),
	validarId,
	express.raw({ type: ["image/jpeg", "image/png", "image/webp"], limit: LIMITE_FOTO }),
	fotos.enviar,
);
router.put(
	"/imoveis/:id/fotos/ordem",
	autorizar("administrador", "gerente", "corretor", "marketing"),
	validarId,
	fotos.ordenar,
);
router.put(
	"/imoveis/:id/fotos/:fotoId",
	autorizar("administrador", "gerente", "corretor", "marketing"),
	validarId,
	fotos.renomear,
);
router.delete(
	"/imoveis/:id/fotos/:fotoId",
	autorizar("administrador", "gerente", "corretor", "marketing"),
	validarId,
	fotos.remover,
);
router.get("/caracteristicas", listarCaracteristicas);
router.post(
	"/imoveis",
	autorizar("administrador", "gerente", "corretor"),
	validarImovel,
	criarImovel,
);
router.get("/imoveis", listarImoveis);
router.get("/imoveis/:id", validarId, buscarImovel);
router.put(
	"/imoveis/:id",
	autorizar("administrador", "gerente", "corretor"),
	validarId,
	validarImovel,
	atualizarImovel,
);
router.delete("/imoveis/:id", autorizar("administrador", "gerente"), validarId, removerImovel);
router.post(
	"/imoveis/:id/solicitacoes-exclusao",
	autorizar("corretor"),
	validarId,
	solicitarExclusao,
);
router.get(
	"/solicitacoes-exclusao",
	autorizar("administrador", "gerente", "corretor"),
	listarSolicitacoes,
);
router.post(
	"/solicitacoes-exclusao/:id/revisao",
	autorizar("administrador", "gerente"),
	validarId,
	revisarSolicitacao,
);

export default router;
