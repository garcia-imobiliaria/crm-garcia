import * as usuarios from "../../src/usuarios/servico";
import { testarPerfis } from "../apoio/permissoes";

testarPerfis({
	criarUsuario: {
		permitidos: ["administrador"],
		executar: (usuario) => usuarios.criarUsuario(usuario, {}),
	},
	reenviarConvite: {
		permitidos: ["administrador"],
		executar: (usuario) => usuarios.reenviarConvite(usuario, crypto.randomUUID()),
	},
	cancelarConvite: {
		permitidos: ["administrador"],
		executar: (usuario) => usuarios.cancelarConvite(usuario, crypto.randomUUID()),
	},
	enviarNovaSenha: {
		permitidos: ["administrador"],
		executar: (usuario) => usuarios.enviarNovaSenha(usuario, crypto.randomUUID()),
	},
});
