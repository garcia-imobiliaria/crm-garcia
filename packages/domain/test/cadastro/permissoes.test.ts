import * as revisao from "../../src/cadastro/revisao";
import * as cadastro from "../../src/cadastro/servico";
import { testarPerfis } from "../apoio/permissoes";

const ID_QUALQUER = "00000000-0000-4000-8000-000000000001";
const EQUIPE = ["administrador", "gerente", "corretor"] as const;

testarPerfis({
	criarLink: {
		permitidos: EQUIPE,
		executar: (usuario) =>
			cadastro.criarLink(usuario, { papel: "locatario", modalidade: "caucao" }),
	},
	listarLinks: { permitidos: EQUIPE, executar: (usuario) => cadastro.listarLinks(usuario, {}) },
	revogarLink: {
		permitidos: EQUIPE,
		executar: (usuario) => cadastro.revogarLink(usuario, ID_QUALQUER),
	},
	listarEnvios: { permitidos: EQUIPE, executar: (usuario) => cadastro.listarEnvios(usuario) },
	lerDocumento: {
		permitidos: EQUIPE,
		executar: (usuario) => cadastro.lerDocumento(usuario, ID_QUALQUER, ID_QUALQUER),
	},
	revisarEnvio: {
		permitidos: EQUIPE,
		executar: (usuario) => revisao.revisarEnvio(usuario, ID_QUALQUER, { acao: "rejeitar" }),
	},
});
