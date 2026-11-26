// src/routes/imovelRoutes.js
// Endpoints usados tanto pelo Web (site/painel) quanto pelo App Mobile.

import express from "express";

import { LIMITE_FOTO } from "@crm/domain/src/armazenamento/conteudo";
import { AGREEMENT_DOCUMENT_TYPES, CONTACT_DOCUMENT_TYPES, CONTACT_PHOTO_TYPES } from "@crm/shared";

import * as arquivo from "../controllers/arquivoController";
import { listarCaracteristicas } from "../controllers/caracteristicaController";
import * as contatos from "../controllers/contatoController";
import * as contratos from "../controllers/contratoController";
import * as documentosImovel from "../controllers/documentoImovelController";
import * as documentosContato from "../controllers/documentosContatoController";
import * as enderecoSugestoesController from "../controllers/enderecoSugestoesController";
import * as fotos from "../controllers/fotoController";
import * as geocodificacaoController from "../controllers/geocodificacaoController";
import * as grupoOlxController from "../controllers/grupoOlxController";
import {
	atualizarImovel,
	buscarImovel,
	criarImovel,
	listarImoveis,
	opcoesCadastro,
	removerImovel,
} from "../controllers/imovelController";
import * as solicitacoes from "../controllers/solicitacaoController";
import autenticar from "../middlewares/autenticar";
import autorizar from "../middlewares/autorizar";
import validarId from "../middlewares/validarId";

import rotasMapeamento from "./mapeamento";

const router = express.Router();

router.use(autenticar);
router.use("/mapeamento", rotasMapeamento);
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
	arquivo.fechar,
);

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
router.get("/contratos/proprios", gestaoContratos, contratos.proprios);
router.put("/contratos/proprios", gestaoContratos, contratos.proprios);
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
	express.raw({ type: [...AGREEMENT_DOCUMENT_TYPES], limit: "10mb" }),
	contratos.anexar,
);
router.delete(
	"/contratos/:id/documentos/:documentoId",
	gestaoContratos,
	validarId,
	contratos.excluirDocumento,
);
router.get(
	"/contratos/:id/documentos/:documentoId",
	gestaoContratos,
	validarId,
	contratos.documento,
);

router.get("/opcoes-cadastro", autorizar("administrador", "gerente", "corretor"), opcoesCadastro);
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
	arquivo.reabrir,
);
router.get("/arquivo", autorizar("administrador", "gerente", "corretor"), arquivo.listar);
router.post("/arquivo", autorizar("administrador", "gerente", "corretor"), arquivo.registrar);
router.get(
	"/arquivo/:id",
	autorizar("administrador", "gerente", "corretor"),
	validarId,
	arquivo.detalhar,
);
router.put(
	"/arquivo/:id",
	autorizar("administrador", "gerente", "corretor"),
	validarId,
	arquivo.editar,
);
router.post(
	"/imoveis/:id/documentos",
	autorizar("administrador", "gerente", "corretor"),
	validarId,
	express.raw({ type: "application/pdf", limit: "10mb" }),
	documentosImovel.anexar,
);
router.get("/documentos/:id", validarId, documentosImovel.ler);
router.delete("/documentos/:id", validarId, documentosImovel.remover);

router.get(
	"/solicitacoes-edicao",
	autorizar("administrador", "gerente", "corretor"),
	solicitacoes.listarEdicoes,
);
router.post(
	"/solicitacoes-edicao/:id/revisao",
	autorizar("administrador", "gerente"),
	validarId,
	solicitacoes.revisarEdicao,
);

router.post(
	"/imoveis/:id/fotos/remover",
	autorizar("administrador", "gerente", "corretor", "marketing"),
	validarId,
	fotos.removerLote,
);

router.get("/fotos/:id", fotos.ler);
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
router.post("/imoveis", autorizar("administrador", "gerente", "corretor"), criarImovel);
router.get("/imoveis", listarImoveis);
router.get("/imoveis/:id", validarId, buscarImovel);
router.put(
	"/imoveis/:id",
	autorizar("administrador", "gerente", "corretor"),
	validarId,
	atualizarImovel,
);
router.delete("/imoveis/:id", autorizar("administrador", "gerente"), validarId, removerImovel);
router.post(
	"/imoveis/:id/solicitacoes-exclusao",
	autorizar("corretor"),
	validarId,
	solicitacoes.solicitarExclusao,
);
router.get(
	"/solicitacoes-exclusao",
	autorizar("administrador", "gerente", "corretor"),
	solicitacoes.listarExclusoes,
);
router.post(
	"/solicitacoes-exclusao/:id/revisao",
	autorizar("administrador", "gerente"),
	validarId,
	solicitacoes.revisarExclusao,
);

export default router;
