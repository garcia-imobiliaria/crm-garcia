// src/routes/imovelRoutes.js
// Endpoints usados tanto pelo Web (site/painel) quanto pelo App Mobile.

const express = require('express');
const router = express.Router();

const {
  criarImovel,
  listarImoveis,
  buscarImovel,
  atualizarImovel,
  removerImovel,
} = require('../controllers/imovelController');

const validarImovel = require('../middlewares/validarImovel');
const autenticar = require('../middlewares/autenticar');
const autorizar = require('../middlewares/autorizar');
const validarId = require('../middlewares/validarId');
const { solicitarExclusao, listarSolicitacoes, revisarSolicitacao } = require('../controllers/exclusaoController');
const { listarCaracteristicas } = require('../controllers/caracteristicaController');

router.use(autenticar);
const contratos=require('../controllers/contratoController');
router.get('/contratos/modelo-base',autorizar('administrador','gerente'),contratos.baixarBase);
router.get('/contratos/configuracao',autorizar('administrador','gerente','corretor'),contratos.configuracao);
router.put('/contratos/configuracao',autorizar('administrador','gerente'),contratos.configuracao);
router.get('/contatos/:id/conjuges',autorizar('administrador','gerente','corretor'),validarId,require('../controllers/contatoController').conjuges);
router.get('/contratos',autorizar('administrador','gerente','corretor'),contratos.listar);
router.post('/contratos',autorizar('administrador','gerente','corretor'),contratos.salvar);
router.get('/contratos/:id',autorizar('administrador','gerente','corretor'),validarId,contratos.detalhe);
router.delete('/contratos/:id',autorizar('administrador','gerente'),validarId,contratos.excluir);
router.put('/contratos/:id',autorizar('administrador','gerente','corretor'),validarId,contratos.salvar);
router.get('/contratos/:id/baixar/:formato',autorizar('administrador','gerente'),validarId,contratos.baixar);
router.post('/contratos/:id/documentos',autorizar('administrador','gerente','corretor'),validarId,express.raw({type:['application/pdf','application/vnd.openxmlformats-officedocument.wordprocessingml.document'],limit:'10mb'}),contratos.anexar);
router.get('/contratos/:id/documentos/:arquivoId',autorizar('administrador','gerente'),validarId,contratos.arquivo);

router.post('/enderecos/sugestoes',autorizar('administrador','gerente','corretor'),require('../controllers/enderecoSugestoesController').buscar);
router.post('/geocodificacao',autorizar('administrador','gerente','corretor'),require('../controllers/geocodificacaoController').localizar);
router.get('/integracoes/grupo-olx', autorizar('administrador','gerente'), require('../controllers/grupoOlxController').conferir);
router.post('/imoveis/:id/fechamento', autorizar('administrador','gerente'), validarId, require('../controllers/fechamentoController').fechar);
const avancado=require('../controllers/cadastroAvancadoController');
const contatos=require('../controllers/contatoController');
const documentosContato=require('../controllers/documentosContatoController');
router.get('/contatos/:id/foto',autorizar('administrador','gerente','corretor'),validarId,documentosContato.foto);
router.put('/contatos/:id/foto',autorizar('administrador','gerente','corretor'),validarId,express.raw({type:['image/jpeg','image/png','image/webp'],limit:'2mb'}),documentosContato.foto);
router.delete('/contatos/:id/foto',autorizar('administrador','gerente','corretor'),validarId,documentosContato.foto);
router.get('/contatos/:id/documentos',autorizar('administrador','gerente','corretor'),validarId,documentosContato.listar);
router.post('/contatos/:id/documentos',autorizar('administrador','gerente','corretor'),validarId,express.raw({type:['application/pdf','image/jpeg','image/png','image/webp'],limit:'10mb'}),documentosContato.enviar);
router.get('/contatos/:id/documentos/:documentoId',autorizar('administrador','gerente','corretor'),validarId,documentosContato.ler);
router.delete('/contatos/:id/documentos/:documentoId',autorizar('administrador','gerente','corretor'),validarId,documentosContato.remover);
router.get('/contatos',autorizar('administrador','gerente','corretor'),contatos.listar);
router.get('/contatos-acessos',autorizar('administrador','gerente','corretor'),contatos.usuariosAcesso);
router.post('/contatos/:id/relacoes',autorizar('administrador','gerente','corretor'),validarId,contatos.relacao);
router.get('/contatos/:id',autorizar('administrador','gerente','corretor'),validarId,contatos.detalhe);
router.post('/contatos/:id/historico',autorizar('administrador','gerente','corretor'),validarId,contatos.historico);
router.post('/contatos/:id/vinculos',autorizar('administrador','gerente','corretor'),validarId,contatos.vincular);

router.get('/opcoes-cadastro',autorizar('administrador','gerente','corretor'),avancado.opcoes);
router.post('/contatos',autorizar('administrador','gerente','corretor'),contatos.salvar);
router.put('/contatos/:id',autorizar('administrador','gerente','corretor'),validarId,contatos.salvar);
router.post('/arquivo/:id/reabrir',autorizar('administrador','gerente','corretor'),validarId,require('../controllers/arquivoReaberturaController').reabrir);
router.get('/arquivo',autorizar('administrador','gerente','corretor'),avancado.listarArquivo);
router.post('/arquivo',autorizar('administrador','gerente','corretor'),avancado.salvarArquivo);
router.get('/arquivo/:id',autorizar('administrador','gerente','corretor'),validarId,avancado.buscarArquivo);
router.put('/arquivo/:id',autorizar('administrador','gerente','corretor'),validarId,avancado.salvarArquivo);
router.post('/imoveis/:id/documentos',autorizar('administrador','gerente','corretor'),validarId,express.raw({type:'application/pdf',limit:'10mb'}),avancado.anexar);
router.get('/documentos/:id',validarId,avancado.lerDocumento);
router.delete('/documentos/:id',validarId,avancado.removerDocumento);
const edicoes = require('../controllers/edicaoController');
router.get('/solicitacoes-edicao', autorizar('administrador','gerente','corretor'), edicoes.listar);
router.post('/solicitacoes-edicao/:id/revisao', autorizar('administrador','gerente'), validarId, edicoes.revisar);
const fotos = require('../controllers/fotoController');
router.post('/imoveis/:id/fotos/remover',autorizar('administrador','gerente','corretor','marketing'),validarId,fotos.removerLote);
const { LIMITE_FOTO } = require('../services/arquivosLocais');
router.get('/arquivos/:nome', fotos.ler);
router.post('/imoveis/:id/fotos', autorizar('administrador', 'gerente', 'corretor', 'marketing'), validarId, express.raw({ type: ['image/jpeg', 'image/png', 'image/webp'], limit: LIMITE_FOTO }), fotos.enviar);
router.put('/imoveis/:id/fotos/ordem', autorizar('administrador', 'gerente', 'corretor', 'marketing'), validarId, fotos.ordenar);
router.put('/imoveis/:id/fotos/:fotoId',autorizar('administrador','gerente','corretor','marketing'),validarId,fotos.renomear);
router.delete('/imoveis/:id/fotos/:fotoId', autorizar('administrador', 'gerente', 'corretor', 'marketing'), validarId, fotos.remover);
router.get('/caracteristicas', listarCaracteristicas);
router.post('/imoveis', autorizar('administrador', 'gerente', 'corretor'), validarImovel, criarImovel);
router.get('/imoveis', listarImoveis);
router.get('/imoveis/:id', validarId, buscarImovel);
router.put('/imoveis/:id', autorizar('administrador', 'gerente', 'corretor'), validarId, validarImovel, atualizarImovel);
router.delete('/imoveis/:id', autorizar('administrador', 'gerente'), validarId, removerImovel);
router.post('/imoveis/:id/solicitacoes-exclusao', autorizar('corretor'), validarId, solicitarExclusao);
router.get('/solicitacoes-exclusao', autorizar('administrador', 'gerente', 'corretor'), listarSolicitacoes);
router.post('/solicitacoes-exclusao/:id/revisao', autorizar('administrador', 'gerente'), validarId, revisarSolicitacao);

module.exports = router;
