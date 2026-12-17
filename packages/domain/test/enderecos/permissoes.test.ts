import { geocodificar } from "../../src/enderecos/geocodificacao";
import { consultarSugestoes } from "../../src/enderecos/sugestoesEndereco";
import { testarPerfis } from "../apoio/permissoes";

const equipe = ["administrador", "gerente", "corretor"] as const;
const semGoogle = () => Promise.reject(new Error("O Google não deve ser chamado."));

testarPerfis({
	consultarSugestoes: {
		permitidos: equipe,
		executar: (usuario) =>
			consultarSugestoes(usuario, { texto: "Rua", sessao: "s" }, "chave", semGoogle),
	},
	geocodificar: {
		permitidos: equipe,
		executar: (usuario) => geocodificar(usuario, "Rua de Teste, 100", "chave", semGoogle),
	},
});
