import * as arquivo from "../../src/arquivo/servico";
import { testarPerfis } from "../apoio/permissoes";

const id = "00000000-0000-4000-8000-000000000001";
const equipe = ["administrador", "gerente", "corretor"] as const;

testarPerfis({
	registrarFechamento: {
		permitidos: ["administrador", "gerente"],
		executar: (usuario) => arquivo.registrarFechamento(usuario, id, {}),
	},
	reabrir: { permitidos: equipe, executar: (usuario) => arquivo.reabrir(usuario, id, {}) },
	listarEventos: { permitidos: equipe, executar: (usuario) => arquivo.listarEventos(usuario, {}) },
	detalharEvento: {
		permitidos: equipe,
		executar: (usuario) => arquivo.detalharEvento(usuario, id),
	},
	registrarEvento: {
		permitidos: equipe,
		executar: (usuario) => arquivo.registrarEvento(usuario, {}),
	},
	recusarEdicaoEvento: {
		permitidos: equipe,
		executar: (usuario) => arquivo.recusarEdicaoEvento(usuario, id),
	},
});
