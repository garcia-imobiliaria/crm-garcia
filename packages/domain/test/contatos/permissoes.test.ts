import * as documentos from "../../src/contatos/documentos";
import * as contatos from "../../src/contatos/servico";
import { testarPerfis } from "../apoio/permissoes";

const id = "00000000-0000-4000-8000-000000000001";
const equipe = ["administrador", "gerente", "corretor"] as const;

testarPerfis({
	listarContatos: {
		permitidos: equipe,
		executar: (usuario) => contatos.listarContatos(usuario, {}),
	},
	detalharContato: {
		permitidos: equipe,
		executar: (usuario) => contatos.detalharContato(usuario, id),
	},
	conferirContato: {
		permitidos: equipe,
		executar: (usuario) => contatos.conferirContato(usuario, {}),
	},
	salvarContato: { permitidos: equipe, executar: (usuario) => contatos.salvarContato(usuario, {}) },
	anotarHistorico: {
		permitidos: equipe,
		executar: (usuario) => contatos.anotarHistorico(usuario, id, ""),
	},
	alterarVinculoImovel: {
		permitidos: equipe,
		executar: (usuario) => contatos.alterarVinculoImovel(usuario, id, {}),
	},
	usuariosParaAcesso: {
		permitidos: equipe,
		executar: (usuario) => contatos.usuariosParaAcesso(usuario),
	},
	alterarRelacao: {
		permitidos: equipe,
		executar: (usuario) => contatos.alterarRelacao(usuario, id, {}),
	},
	conjugeDoContato: {
		permitidos: equipe,
		executar: (usuario) => contatos.conjugeDoContato(usuario, id),
	},
	listarDocumentos: {
		permitidos: equipe,
		executar: (usuario) => documentos.listarDocumentos(usuario, id),
	},
	anexarDocumento: {
		permitidos: equipe,
		executar: (usuario) =>
			documentos.anexarDocumento(usuario, id, {
				mime: "",
				conteudo: null,
				nome: undefined,
				tipo: null,
			}),
	},
	lerDocumento: {
		permitidos: equipe,
		executar: (usuario) => documentos.lerDocumento(usuario, id, id),
	},
	removerDocumento: {
		permitidos: equipe,
		executar: (usuario) => documentos.removerDocumento(usuario, id, id),
	},
	lerFoto: { permitidos: equipe, executar: (usuario) => documentos.lerFoto(usuario, id) },
	gravarFoto: {
		permitidos: equipe,
		executar: (usuario) => documentos.gravarFoto(usuario, id, { mime: "", conteudo: null }),
	},
	removerFoto: { permitidos: equipe, executar: (usuario) => documentos.removerFoto(usuario, id) },
});
