import * as mapeamento from "../../src/mapeamento/servico";
import { testarPerfis } from "../apoio/permissoes";

const id = "00000000-0000-4000-8000-000000000001";
const equipe = ["administrador", "gerente", "corretor"] as const;
const area = {
	id,
	versao: 1,
	nome: "Área",
	pasta: "",
	cor: "#000000",
	opacidade: 50,
	pontos: [
		[0, 0],
		[1, 0],
		[0, 1],
	] satisfies [number, number][],
	compartilhada: false,
};

testarPerfis({
	reservarVistaRua: {
		permitidos: equipe,
		executar: (usuario) => mapeamento.reservarVistaRua(usuario),
	},
	avisosVistaRua: {
		permitidos: ["administrador"],
		executar: (usuario) => mapeamento.avisosVistaRua(usuario),
	},
	listarPins: { permitidos: equipe, executar: (usuario) => mapeamento.listarPins(usuario) },
	criarPin: {
		permitidos: equipe,
		executar: (usuario) => mapeamento.criarPin(usuario, "Pin", [0, 0]),
	},
	alterarPin: {
		permitidos: equipe,
		executar: (usuario) => mapeamento.alterarPin(usuario, id, "Pin"),
	},
	excluirPin: { permitidos: equipe, executar: (usuario) => mapeamento.excluirPin(usuario, id) },
	equipe: { permitidos: equipe, executar: (usuario) => mapeamento.equipe(usuario) },
	listarAreas: { permitidos: equipe, executar: (usuario) => mapeamento.listarAreas(usuario) },
	salvarArea: {
		permitidos: equipe,
		executar: (usuario) => mapeamento.salvarArea(usuario, area),
	},
	excluirArea: {
		permitidos: equipe,
		executar: (usuario) => mapeamento.excluirArea(usuario, id, 1),
	},
	negociar: {
		permitidos: ["administrador", "gerente"],
		executar: (usuario) => mapeamento.negociar(usuario, id, {}),
	},
	historico: { permitidos: equipe, executar: (usuario) => mapeamento.historico(usuario, id) },
	opcoesImoveis: {
		permitidos: equipe,
		executar: (usuario) => mapeamento.opcoesImoveis(usuario, id),
	},
	vincularImovel: {
		permitidos: equipe,
		executar: (usuario) => mapeamento.vincularImovel(usuario, id, id, true),
	},
});
