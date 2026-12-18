import * as imoveisProprios from "../../src/contratos/imoveisProprios";
import * as contratos from "../../src/contratos/servico";
import { testarPerfis } from "../apoio/permissoes";

const id = "00000000-0000-4000-8000-000000000001";
const equipe = ["administrador", "gerente", "corretor"] as const;
const gestao = ["administrador", "gerente"] as const;

testarPerfis({
	lerImoveisProprios: {
		permitidos: gestao,
		executar: (usuario) => imoveisProprios.lerImoveisProprios(usuario),
	},
	gravarImoveisProprios: {
		permitidos: gestao,
		executar: (usuario) => imoveisProprios.gravarImoveisProprios(usuario, {}),
	},
	documentoModeloBase: {
		permitidos: gestao,
		executar: (usuario) => contratos.documentoModeloBase(usuario, "locacao", "fiador"),
	},
	documentoModeloBaseCadastro: {
		permitidos: gestao,
		executar: (usuario) =>
			contratos.documentoModeloBase(usuario, "locacao", undefined, "ficha_locacao", "docx"),
	},
	lerConfiguracao: {
		permitidos: equipe,
		executar: (usuario) => contratos.lerConfiguracao(usuario),
	},
	gravarConfiguracao: {
		permitidos: gestao,
		executar: (usuario) => contratos.gravarConfiguracao(usuario, {}),
	},
	listarContratos: {
		permitidos: equipe,
		executar: (usuario) => contratos.listarContratos(usuario),
	},
	salvarContrato: {
		permitidos: equipe,
		executar: (usuario) => contratos.salvarContrato(usuario, {}),
	},
	detalharContrato: {
		permitidos: equipe,
		executar: (usuario) => contratos.detalharContrato(usuario, id),
	},
	excluirContrato: {
		permitidos: gestao,
		executar: (usuario) => contratos.excluirContrato(usuario, id, 1),
	},
	documentoVistoria: {
		permitidos: gestao,
		executar: (usuario) => contratos.documentoVistoria(usuario, id, "pdf"),
	},
	documentoDaVersao: {
		permitidos: gestao,
		executar: (usuario) => contratos.documentoDaVersao(usuario, id, { formato: "pdf" }),
	},
	anexarDocumento: {
		permitidos: equipe,
		executar: (usuario) =>
			contratos.anexarDocumento(usuario, id, { mime: "", conteudo: null, nome: undefined }),
	},
	documentoDoContrato: {
		permitidos: gestao,
		executar: (usuario) => contratos.documentoDoContrato(usuario, id, id),
	},
	excluirDocumento: {
		permitidos: gestao,
		executar: (usuario) => contratos.excluirDocumento(usuario, id, id, true),
	},
});
