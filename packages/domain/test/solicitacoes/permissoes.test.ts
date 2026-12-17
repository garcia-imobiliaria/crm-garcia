import * as solicitacoes from "../../src/solicitacoes/servico";
import { testarPerfis } from "../apoio/permissoes";

const id = "00000000-0000-4000-8000-000000000001";
const equipe = ["administrador", "gerente", "corretor"] as const;
const gestao = ["administrador", "gerente"] as const;

testarPerfis({
	listarEdicoes: {
		permitidos: equipe,
		executar: (usuario) => solicitacoes.listarEdicoes(usuario, {}),
	},
	revisarEdicao: {
		permitidos: gestao,
		executar: (usuario) => solicitacoes.revisarEdicao(usuario, id, {}),
	},
	solicitarExclusao: {
		permitidos: ["corretor"],
		executar: (usuario) => solicitacoes.solicitarExclusao(usuario, id, {}),
	},
	listarExclusoes: {
		permitidos: equipe,
		executar: (usuario) => solicitacoes.listarExclusoes(usuario, {}),
	},
	revisarExclusao: {
		permitidos: gestao,
		executar: (usuario) => solicitacoes.revisarExclusao(usuario, id, {}),
	},
});
