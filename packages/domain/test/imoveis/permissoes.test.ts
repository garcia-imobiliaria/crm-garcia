import * as documentos from "../../src/imoveis/documentos";
import * as fotos from "../../src/imoveis/fotos";
import * as imoveis from "../../src/imoveis/servico";
import { testarPerfis } from "../apoio/permissoes";

const id = "00000000-0000-4000-8000-000000000001";
const equipe = ["administrador", "gerente", "corretor"] as const;
const galeria = ["administrador", "gerente", "corretor", "marketing"] as const;

testarPerfis({
	opcoesCadastro: { permitidos: equipe, executar: (usuario) => imoveis.opcoesCadastro(usuario) },
	criarImovel: { permitidos: equipe, executar: (usuario) => imoveis.criarImovel(usuario, {}) },
	atualizarImovel: {
		permitidos: equipe,
		executar: (usuario) => imoveis.atualizarImovel(usuario, id, {}),
	},
	removerImovel: {
		permitidos: ["administrador", "gerente"],
		executar: (usuario) => imoveis.removerImovel(usuario, id),
	},
	anexarDocumento: {
		permitidos: equipe,
		executar: (usuario) =>
			documentos.anexarDocumento(usuario, id, { conteudo: null, tipo: null, nome: undefined }),
	},
	enviarFoto: {
		permitidos: galeria,
		executar: (usuario) => fotos.enviarFoto(usuario, id, { conteudo: null, mime: "" }),
	},
	ordenarFotos: { permitidos: galeria, executar: (usuario) => fotos.ordenarFotos(usuario, id, []) },
	renomearFoto: {
		permitidos: galeria,
		executar: (usuario) => fotos.renomearFoto(usuario, id, id, ""),
	},
	removerFoto: { permitidos: galeria, executar: (usuario) => fotos.removerFoto(usuario, id, id) },
	removerFotos: { permitidos: galeria, executar: (usuario) => fotos.removerFotos(usuario, id, []) },
});
