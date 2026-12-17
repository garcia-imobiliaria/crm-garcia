import { beforeEach, vi } from "vitest";

import { geocodificar } from "../../src/enderecos/geocodificacao";
import { sugerirEnderecos } from "../../src/enderecos/sugestoesEndereco";
import { testarPerfis } from "../apoio/permissoes";

const equipe = ["administrador", "gerente", "corretor"] as const;
const semGoogle = () => Promise.reject(new Error("O Google não deve ser chamado."));

// Sem chave configurada: a recusa por perfil vem antes do aviso de configuração (503).
beforeEach(() => {
	vi.stubEnv("GOOGLE_PLACES_API_KEY", "");
	vi.stubEnv("GOOGLE_GEOCODING_API_KEY", "");
});

testarPerfis({
	sugerirEnderecos: {
		permitidos: equipe,
		executar: (usuario) => sugerirEnderecos(usuario, { texto: "Rua", sessao: "s" }, semGoogle),
	},
	geocodificar: {
		permitidos: equipe,
		executar: (usuario) =>
			geocodificar(usuario, { endereco: "Rua de Teste, 100, João Pessoa, PB" }, semGoogle),
	},
});
