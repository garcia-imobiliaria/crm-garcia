import * as usuarios from "../../src/usuarios/servico";
import { testarPerfis } from "../apoio/permissoes";

testarPerfis({
	criarUsuario: {
		permitidos: ["administrador"],
		executar: (usuario) => usuarios.criarUsuario(usuario, {}),
	},
});
