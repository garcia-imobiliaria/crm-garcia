import { afterEach, expect, test, vi } from "vitest";

import { acknowledgement } from "@crm/shared";

import { enviarApi, enviarArquivo } from "../lib/api-client";

afterEach(() => {
	vi.unstubAllGlobals();
});

test("a recusa da API chega com os campos e o contato que já existe", async () => {
	const existente = { id: "00000000-0000-4000-8000-000000000001", nome: "Ana Souza" };
	vi.stubGlobal("fetch", () =>
		Promise.resolve(
			Response.json(
				{
					sucesso: false,
					mensagem: "Já existe um contato com este CPF: Ana Souza.",
					campos: { cpf: "repetido" },
					contato_existente: existente,
				},
				{ status: 409 },
			),
		),
	);
	await expect(enviarApi("/contatos", acknowledgement, { body: {} })).rejects.toMatchObject({
		message: "Já existe um contato com este CPF: Ana Souza.",
		campos: { cpf: "repetido" },
		contatoExistente: existente,
	});
});

test("sem conexão, a mensagem é para a pessoa, e não a do navegador", async () => {
	vi.stubGlobal("fetch", () => Promise.reject(new TypeError("Failed to fetch")));
	const mensagem = "Não foi possível conectar. Verifique sua conexão e tente novamente.";
	await expect(enviarApi("/contatos", acknowledgement, { body: {} })).rejects.toThrow(mensagem);
	const foto = new File(["x"], "foto.png", { type: "image/png" });
	await expect(enviarArquivo("/contatos/1/foto", acknowledgement, foto)).rejects.toThrow(mensagem);
});
