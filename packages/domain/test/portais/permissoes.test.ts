import { conferirGrupoOlx } from "../../src/portais/servico";
import { testarPerfis } from "../apoio/permissoes";

testarPerfis({
	conferirGrupoOlx: {
		permitidos: ["administrador", "gerente"],
		executar: (usuario) => conferirGrupoOlx(usuario),
	},
});
