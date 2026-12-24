import { expect, test } from "vitest";

import {
	acknowledgement,
	contactAccessUsersResponse,
	contactDetailResponse,
	contactListResponse,
	contactWriteResponse,
	failureEnvelope,
	formOptionsResponse,
	propertyWriteResponse,
} from "@crm/shared";
import { checked, cnpj, cpf, item, parsed, rawData } from "@crm/testing";

import { como, db, ficha, idDe, novoImovel, stack } from "../support/stack";

/**
 * Lists contacts as the manager sees them and returns their ids.
 *
 * @param query - Query string without `?`.
 *
 * @returns The ids on the first page.
 */
async function idsListados(query: string): Promise<string[]> {
	const lista = checked(
		await como("gerente").get(`/api/contatos?${query}`),
		200,
		contactListResponse,
	);
	return lista.dados.map((contato) => contato.id);
}

test("contatos únicos em vários papéis, percentuais e edição de cônjuge", async () => {
	const corretor = como("corretor");
	const primeiro = checked(
		await corretor.post("/api/contatos", { nome: "Contato A", conjuge_nome: "Cônjuge A" }),
		201,
		contactWriteResponse,
	).dados;
	const segundo = checked(
		await corretor.post("/api/contatos", { nome: "Contato B", tipo_pessoa: "juridica" }),
		201,
		contactWriteResponse,
	).dados;
	const imovel = await novoImovel("corretor", {
		proprietarios: [
			{ id: primeiro.id, percentual: 50 },
			{ id: segundo.id, percentual: 50 },
		],
		dados_complementares: {
			captador_contato_id: primeiro.id,
			corretores: [primeiro.id, segundo.id],
		},
	});
	const url = `/api/imoveis/${imovel.id}`;
	const salvo = await ficha("corretor", imovel.id);
	expect(salvo.proprietarios).toHaveLength(2);
	expect(salvo.responsaveis?.corretor).toBe("Contato A, Contato B");
	expect(salvo.responsaveis?.captador).toBe("Contato A");
	for (const corpo of [
		{ proprietarios: [{ id: primeiro.id, percentual: 40 }] },
		{ dados_complementares: { corretores: [primeiro.id, primeiro.id] } },
	])
		expect((await corretor.put(url, corpo)).status).toBe(400);

	const privado = checked(
		await como("gerente").post("/api/contatos", { nome: "Contato privado" }),
		201,
		contactWriteResponse,
	).dados;
	expect(
		(await corretor.put(url, { dados_complementares: { corretores: [privado.id] } })).status,
	).toBe(400);
	expect(
		(await corretor.put(`/api/contatos/${privado.id}`, { nome: "Não autorizado" })).status,
	).toBe(404);
	checked(
		await corretor.put(`/api/contatos/${primeiro.id}`, {
			nome: "Contato A revisado",
			conjuge_nome: "Novo cônjuge",
		}),
		200,
		contactWriteResponse,
	);
	const opcoes = checked(await corretor.get("/api/opcoes-cadastro"), 200, formOptionsResponse);
	expect(opcoes.contatos.find((contato) => contato.id === primeiro.id)?.conjuge_nome).toBe(
		"Novo cônjuge",
	);

	checked(
		await corretor.put(url, {
			proprietarios: [{ id: segundo.id, percentual: 100 }],
			dados_complementares: {
				corretores: [],
				captador_contato_id: null,
			},
		}),
		200,
		propertyWriteResponse,
	);
	const final = await ficha("corretor", imovel.id);
	expect(final.proprietarios).toHaveLength(1);
	expect(item(final.proprietarios ?? []).id).toBe(segundo.id);
	expect(final.responsaveis?.corretor).toBeNull();
});

test("contatos: duplicidade normalizada, concorrência, edição parcial e dados antigos preservados", async () => {
	const gerente = como("gerente");
	const contato = checked(
		await gerente.post("/api/contatos", {
			nome: "Identidade Única",
			telefone: "(83) 98888-1122",
			email: "unico@exemplo.test",
			cpf: "123.456.789-01",
			rg: "12.345-X",
		}),
		201,
		contactWriteResponse,
	).dados;
	for (const extra of [
		{ telefone: "+55 83 98888 1122" },
		{ email: " UNICO@EXEMPLO.TEST " },
		{ cpf: "12345678901" },
		{ rg: "12345X" },
	])
		expect(
			(await como("corretor").post("/api/contatos", { nome: "Tentativa repetida", ...extra }))
				.status,
		).toBe(409);
	const simultaneos = await Promise.all(
		[1, 2].map((tentativa) =>
			gerente.post("/api/contatos", {
				nome: `Concorrente ${String(tentativa)}`,
				email: "concorrencia@exemplo.test",
			}),
		),
	);
	expect(simultaneos.map((resposta) => resposta.status).sort()).toEqual([201, 409]);
	checked(
		await gerente.put(`/api/contatos/${contato.id}`, { nome: "Nome revisado" }),
		200,
		contactWriteResponse,
	);
	const detalhe = checked(
		await gerente.get(`/api/contatos/${contato.id}`),
		200,
		contactDetailResponse,
	).dados;
	expect(detalhe.telefone).toBe(contato.telefone);
	expect(detalhe.cpf).toBe(contato.cpf);
	expect(detalhe.historico.length).toBeGreaterThanOrEqual(2);
	expect((await como("corretor").get(`/api/contatos/${contato.id}`)).status).toBe(404);
	expect((await como("marketing").get("/api/contatos")).status).toBe(403);
	// Papéis não são gravados pela API; leads vêm de importações, que gravam o papel direto.
	expect(await idsListados("tipo=lead&busca=Nome")).not.toContain(contato.id);
	await db.query("UPDATE contatos SET papeis=ARRAY['lead'] WHERE id=$1", [contato.id]);
	expect(await idsListados("tipo=lead&busca=Nome")).toContain(contato.id);
	expect(await idsListados("tipo=recentes&busca=Nome%20revisado")).toContain(contato.id);
	checked(
		await gerente.post(`/api/contatos/${contato.id}/historico`, {
			texto: "Ligação de acompanhamento",
		}),
		201,
		acknowledgement,
	);

	const imovelInquilino = await novoImovel("gerente", { titulo: "Imóvel do inquilino" });
	const vinculos = `/api/contatos/${contato.id}/vinculos`;
	checked(
		await gerente.post(vinculos, { imovel_id: imovelInquilino.id, papel: "inquilino" }),
		200,
		acknowledgement,
	);
	expect(await idsListados("tipo=inquilino&busca=Nome%20revisado")).toContain(contato.id);
	const ficha = checked(
		await gerente.get(`/api/contatos/${contato.id}`),
		200,
		contactDetailResponse,
	).dados;
	expect(
		ficha.imoveis.some(
			(item) => item.id === imovelInquilino.id && item.papeis.includes("inquilino"),
		),
	).toBe(true);
	expect(ficha.historico.some((item) => item.texto === "Ligação de acompanhamento")).toBe(true);
	checked(
		await gerente.post(vinculos, {
			imovel_id: imovelInquilino.id,
			papel: "inquilino",
			remover: true,
		}),
		200,
		acknowledgement,
	);
	const depois = checked(
		await gerente.get(`/api/contatos/${contato.id}`),
		200,
		contactDetailResponse,
	).dados;
	expect(depois.imoveis.some((item) => item.id === imovelInquilino.id)).toBe(false);
});

test("contato vinculado como interessado aparece na lista e na ficha conforme o contrato", async () => {
	const gerente = como("gerente");
	const contato = checked(
		await gerente.post("/api/contatos", { nome: "Interessado no imóvel" }),
		201,
		contactWriteResponse,
	).dados;
	const imovelInteresse = await novoImovel("gerente", { titulo: "Imóvel de interesse" });
	checked(
		await gerente.post(`/api/contatos/${contato.id}/vinculos`, {
			imovel_id: imovelInteresse.id,
			papel: "interessado",
		}),
		200,
		acknowledgement,
	);
	const lista = checked(
		await gerente.get("/api/contatos?busca=Interessado%20no%20im%C3%B3vel"),
		200,
		contactListResponse,
	).dados;
	expect(lista.find((item) => item.id === contato.id)?.papeis).toEqual(["interessado"]);
	const detalhe = checked(
		await gerente.get(`/api/contatos/${contato.id}`),
		200,
		contactDetailResponse,
	).dados;
	expect(detalhe.papeis_efetivos).toEqual(["interessado"]);
});

/**
 * Creates a contact as a profile and checks the 201 against the contract.
 *
 * @param perfil - Profile of the seeded account that creates it.
 * @param corpo - Contact body.
 *
 * @returns The created contact.
 */
async function criarContato(
	perfil: "administrador" | "gerente" | "corretor",
	corpo: Record<string, unknown>,
) {
	return checked(await como(perfil).post("/api/contatos", corpo), 201, contactWriteResponse).dados;
}

test("contatos completos: telefones, privacidade, bancos e vínculos recíprocos", async () => {
	const gerente = como("gerente"),
		corretor = como("corretor"),
		idCorretor = await idDe("corretor");
	const contato = await criarContato("gerente", {
		nome: "Contato completo QA",
		sexo: "feminino",
		privado: true,
		telefones: [{ numero: "+55 (83) 97777-3311" }, { numero: "+55 (83) 3226-1188" }],
		endereco: { logradouro: "Rua QA", numero: "25", cidade: "João Pessoa", estado: "PB" },
		dados_bancarios: {
			banco: "Banco QA",
			agencia: "001",
			conta: "222-1",
			pix: "teste@exemplo.test",
		},
	});
	expect(contato.telefone).toBe("+5583977773311");
	expect(contato.telefones).toEqual([{ numero: "+5583977773311" }, { numero: "+558332261188" }]);
	expect(contato.endereco?.numero).toBe("25");
	expect(contato.dados_bancarios?.conta).toBe("222-1");
	expect(contato.sexo).toBe("feminino");
	// Telefones adicionais também são únicos entre contatos.
	expect(
		(
			await gerente.post("/api/contatos", {
				nome: "Telefone repetido QA",
				telefones: [{ numero: "+558332261188" }],
			})
		).status,
	).toBe(409);
	expect(
		(
			await gerente.post("/api/contatos", {
				nome: "Telefone primário repetido QA",
				telefone: "(83) 3226-1188",
			})
		).status,
	).toBe(409);

	// Privado: só gestão, criador e quem foi liberado.
	expect((await corretor.get(`/api/contatos/${contato.id}`)).status).toBe(404);
	checked(
		await gerente.put(`/api/contatos/${contato.id}`, {
			nome: contato.nome,
			acesso_usuarios: [idCorretor],
		}),
		200,
		contactWriteResponse,
	);
	const liberado = await corretor.get(`/api/contatos/${contato.id}`);
	expect(checked(liberado, 200, contactDetailResponse).dados.gerenciar_acesso).toBe(false);
	for (const oculto of ["dados_bancarios", "acesso_usuarios", "bloqueados"])
		expect(rawData(liberado)).not.toHaveProperty(oculto);
	// Só a gestão e o criador alteram privacidade e dados bancários.
	for (const corpo of [{ privado: false }, { dados_bancarios: { pix: "alterado" } }]) {
		const negado = await corretor.put(`/api/contatos/${contato.id}`, {
			nome: contato.nome,
			...corpo,
		});
		expect(negado.status, JSON.stringify(corpo)).toBe(403);
		parsed(negado, failureEnvelope);
	}
	// Mesmos valores não são alteração: o corretor liberado edita o restante do cadastro.
	const editado = await corretor.put(`/api/contatos/${contato.id}`, {
		nome: "Contato completo QA",
		privado: true,
	});
	checked(editado, 200, contactWriteResponse);
	expect(rawData(editado)).not.toHaveProperty("dados_bancarios");

	// Compartilhado, mas bloqueado para o corretor.
	checked(
		await gerente.put(`/api/contatos/${contato.id}`, {
			nome: contato.nome,
			privado: false,
			bloqueados: [idCorretor],
		}),
		200,
		contactWriteResponse,
	);
	expect((await corretor.get(`/api/contatos/${contato.id}`)).status).toBe(404);
	const opcoes = checked(await corretor.get("/api/opcoes-cadastro"), 200, formOptionsResponse);
	expect(opcoes.contatos.some((item) => item.id === contato.id)).toBe(false);

	// Vínculos pessoais aparecem nas duas fichas e são removidos dos dois lados.
	const parente = await criarContato("gerente", { nome: "Parente QA" });
	checked(
		await gerente.post(`/api/contatos/${contato.id}/relacoes`, {
			contato_id: parente.id,
			tipo: "irma",
		}),
		200,
		acknowledgement,
	);
	const deB = checked(
		await gerente.get(`/api/contatos/${parente.id}`),
		200,
		contactDetailResponse,
	).dados;
	expect(deB.relacoes).toHaveLength(1);
	expect(item(deB.relacoes)).toMatchObject({
		contato_id: contato.id,
		origem: contato.id,
		tipo: "irma",
	});
	checked(
		await gerente.post(`/api/contatos/${parente.id}/relacoes`, {
			contato_id: contato.id,
			tipo: "irma",
			remover: true,
		}),
		200,
		acknowledgement,
	);
	expect(
		checked(await gerente.get(`/api/contatos/${contato.id}`), 200, contactDetailResponse).dados
			.relacoes,
	).toEqual([]);

	// Ao sair da lista, o número fica livre para outro contato.
	checked(
		await gerente.put(`/api/contatos/${contato.id}`, {
			nome: contato.nome,
			telefones: [{ numero: "+5583977773311" }],
		}),
		200,
		contactWriteResponse,
	);
	await criarContato("gerente", {
		nome: "Número liberado QA",
		telefones: [{ numero: "+558332261188" }],
	});
	// Papéis enviados pelo formulário são ignorados: vêm dos vínculos.
	checked(
		await gerente.put(`/api/contatos/${contato.id}`, {
			nome: contato.nome,
			papeis: ["proprietario", "lead"],
		}),
		200,
		contactWriteResponse,
	);
	expect(
		checked(await gerente.get(`/api/contatos/${contato.id}`), 200, contactDetailResponse).dados
			.papeis_efetivos,
	).toEqual([]);
});

test("contato compartilhado aparece aos corretores sem os dados bancários", async () => {
	const contato = await criarContato("gerente", {
		nome: "Contato compartilhado QA",
		privado: false,
		dados_bancarios: { banco: "Banco QA", conta: "123-4" },
	});
	const corretor = como("corretor");
	const ficha = await corretor.get(`/api/contatos/${contato.id}`);
	expect(checked(ficha, 200, contactDetailResponse).dados.privado).toBe(false);
	expect(rawData(ficha)).not.toHaveProperty("dados_bancarios");
	const lista = checked(
		await corretor.get("/api/contatos?busca=Contato%20compartilhado%20QA"),
		200,
		contactListResponse,
	).dados;
	expect(lista.map((item) => item.id)).toContain(contato.id);
	// Sem `privado`, a API mantém o padrão do banco: privado.
	const padrao = await criarContato("gerente", { nome: "Contato padrão QA" });
	expect(padrao.privado).toBe(true);
	expect((await corretor.get(`/api/contatos/${padrao.id}`)).status).toBe(404);
	// O criador vê o próprio contato, mesmo privado, com os dados bancários.
	const proprio = await criarContato("corretor", {
		nome: "Contato do corretor QA",
		dados_bancarios: { pix: "corretor@exemplo.test" },
	});
	const doCriador = checked(
		await corretor.get(`/api/contatos/${proprio.id}`),
		200,
		contactDetailResponse,
	).dados;
	expect(doCriador.gerenciar_acesso).toBe(true);
	expect(doCriador.dados_bancarios?.pix).toBe("corretor@exemplo.test");
});

test("a busca encontra o contato pelo CPF ou CNPJ, com ou sem pontuação, respeitando o acesso", async () => {
	const digitosCpf = cpf(),
		digitosCnpj = cnpj();
	const comMascaraCpf = `${digitosCpf.slice(0, 3)}.${digitosCpf.slice(3, 6)}.${digitosCpf.slice(6, 9)}-${digitosCpf.slice(9)}`;
	const comMascaraCnpj = `${digitosCnpj.slice(0, 2)}.${digitosCnpj.slice(2, 5)}.${digitosCnpj.slice(5, 8)}/${digitosCnpj.slice(8, 12)}-${digitosCnpj.slice(12)}`;
	const pessoa = await criarContato("gerente", {
		nome: "Busca documento pessoa QA",
		cpf: comMascaraCpf,
		privado: false,
	});
	const empresa = await criarContato("gerente", {
		nome: "Busca documento empresa QA",
		tipo_pessoa: "juridica",
		cnpj: digitosCnpj,
		privado: false,
	});
	const reservado = await criarContato("gerente", {
		nome: "Busca documento reservado QA",
		cpf: digitosCpf.replace(/^\d/, (digito) => String((Number(digito) + 1) % 10)),
	});
	const buscar = async (perfil: "gerente" | "corretor", termo: string) =>
		checked(
			await como(perfil).get(`/api/contatos?busca=${encodeURIComponent(termo)}`),
			200,
			contactListResponse,
		).dados.map((contato) => contato.id);

	// CPF: pontuado ou só dígitos, inteiro ou parte dele, acha o mesmo contato.
	for (const termo of [
		comMascaraCpf,
		digitosCpf,
		digitosCpf.slice(2, 9),
		comMascaraCpf.slice(0, 7),
	])
		expect(await buscar("gerente", termo), termo).toContain(pessoa.id);
	// CNPJ guardado sem pontuação também é achado pelo texto pontuado e vice-versa.
	for (const termo of [comMascaraCnpj, digitosCnpj, comMascaraCnpj.slice(0, 10)])
		expect(await buscar("gerente", termo), termo).toContain(empresa.id);
	expect(await buscar("gerente", digitosCpf)).not.toContain(empresa.id);
	// Documento de outra pessoa não traz o contato.
	expect(await buscar("gerente", digitosCnpj)).not.toContain(pessoa.id);
	// A busca por nome continua valendo.
	expect(await buscar("gerente", "Busca documento pessoa QA")).toContain(pessoa.id);
	// O corretor vê o contato compartilhado, mas não o privado de outra pessoa, nem pelo CPF.
	expect(await buscar("corretor", digitosCpf)).toContain(pessoa.id);
	expect(await buscar("corretor", reservado.cpf ?? "")).not.toContain(reservado.id);
	expect(await buscar("gerente", reservado.cpf ?? "")).toContain(reservado.id);
});

test("a busca encontra o contato pelo nome com ou sem acento, respeitando o acesso", async () => {
	const contato = await criarContato("gerente", {
		nome: "José Araújo Conceição Muñoz QA",
		privado: false,
	});
	const reservado = await criarContato("gerente", { nome: "José Araújo Reservado QA" });
	const buscar = async (perfil: "gerente" | "corretor", termo: string) =>
		checked(
			await como(perfil).get(`/api/contatos?busca=${encodeURIComponent(termo)}`),
			200,
			contactListResponse,
		).dados.map((encontrado) => encontrado.id);

	for (const termo of ["Jose Araujo Conceicao", "JOSÉ ARAÚJO CONCEIÇÃO", "Araujo Conceicao Munoz"])
		expect(await buscar("gerente", termo), termo).toContain(contato.id);
	expect(await buscar("gerente", "Josefa Araujo Conceicao")).not.toContain(contato.id);
	expect(await buscar("corretor", "Jose Araujo Conceicao")).toContain(contato.id);
	expect(await buscar("corretor", "Jose Araujo Reservado")).not.toContain(reservado.id);
});

test("contatos completos rejeitam dados inválidos", async () => {
	const gerente = como("gerente");
	const idMarketing = await idDe("marketing");
	const doze = Array.from({ length: 11 }, (_, numero) => ({
		numero: `+55 83 9${String(numero).padStart(4, "0")}-0000`,
	}));
	for (const corpo of [
		{ sexo: "indefinido" },
		{ telefones: doze },
		{ telefones: [{ numero: "abc" }] },
		{ telefones: [{ numero: "+1 202 555 0100", ddi: "55" }] },
		{ telefones: [{ numero: "(83) 9999" }] },
		{ telefones: [{ numero: "+55 83 99999-0000" }, { numero: "+55 (83) 99999-0000" }] },
		{ telefones: "83999990000" },
		{ endereco: ["Rua"] },
		{ endereco: null },
		{ endereco: { cidade: "x".repeat(181) } },
		{ dados_bancarios: { pix: 42 } },
		{ privado: "sim" },
		{ acesso_usuarios: ["nao-e-uuid"] },
		{ acesso_usuarios: [idMarketing] },
		{ bloqueados: ["00000000-0000-4000-8000-000000000000"] },
	]) {
		const resposta = await gerente.post("/api/contatos", { nome: "Contato inválido QA", ...corpo });
		expect(resposta.status, JSON.stringify(corpo)).toBe(400);
		parsed(resposta, failureEnvelope);
	}
});

test("usuários para o controle de acesso: perfis do painel e o usuário atual", async () => {
	expect((await stack.anonymous().get("/api/contatos-acessos")).status).toBe(401);
	for (const perfil of ["marketing", "financeiro"] as const)
		expect((await como(perfil).get("/api/contatos-acessos")).status, perfil).toBe(403);
	for (const perfil of ["administrador", "gerente", "corretor"] as const) {
		const lista = checked(
			await como(perfil).get("/api/contatos-acessos"),
			200,
			contactAccessUsersResponse,
		).dados;
		const atual = lista.filter((usuario) => usuario.atual);
		expect(
			atual.map((usuario) => usuario.id),
			perfil,
		).toEqual([await idDe(perfil)]);
		expect(new Set(lista.map((usuario) => usuario.perfil))).toEqual(
			new Set(["administrador", "gerente", "corretor"]),
		);
	}
});

test("vínculos pessoais: validação, acesso por perfil e contato inexistente", async () => {
	const gerente = como("gerente");
	const contatoOrigem = await criarContato("gerente", { nome: "Vínculo A QA" });
	const vinculado = await criarContato("gerente", { nome: "Vínculo B QA" });
	const url = `/api/contatos/${contatoOrigem.id}/relacoes`;
	for (const corpo of [
		{ contato_id: contatoOrigem.id, tipo: "conjuge" },
		{ contato_id: vinculado.id, tipo: "primo" },
		{ contato_id: "nao-e-uuid", tipo: "pai" },
		{},
	]) {
		const resposta = await gerente.post(url, corpo);
		expect(resposta.status, JSON.stringify(corpo)).toBe(400);
		parsed(resposta, failureEnvelope);
	}
	const corpo = { contato_id: vinculado.id, tipo: "socio" };
	expect((await stack.anonymous().post(url, corpo)).status).toBe(401);
	for (const perfil of ["marketing", "financeiro"] as const)
		expect((await como(perfil).post(url, corpo)).status, perfil).toBe(403);
	// Corretor sem acesso a um dos dois contatos.
	const doCorretor = await criarContato("corretor", { nome: "Vínculo do corretor QA" });
	expect(
		(
			await como("corretor").post(`/api/contatos/${doCorretor.id}/relacoes`, {
				contato_id: contatoOrigem.id,
				tipo: "socio",
			})
		).status,
	).toBe(404);
	expect((await como("corretor").post(url, corpo)).status).toBe(404);
	const inexistente = "00000000-0000-4000-8000-000000000000";
	expect((await gerente.post(`/api/contatos/${inexistente}/relacoes`, corpo)).status).toBe(404);
	expect((await gerente.post(url, { contato_id: inexistente, tipo: "socio" })).status).toBe(404);
	for (const perfil of ["administrador", "gerente"] as const)
		checked(await como(perfil).post(url, corpo), 200, acknowledgement);
	expect(
		checked(await gerente.get(`/api/contatos/${contatoOrigem.id}`), 200, contactDetailResponse)
			.dados.relacoes,
	).toHaveLength(1);
});

test("vínculo pessoal e telefones reservados resistem a gravações simultâneas", async () => {
	const gerente = como("gerente");
	const concorrente = await criarContato("gerente", { nome: "Simultâneo A QA" });
	const simultaneo = await criarContato("gerente", { nome: "Simultâneo B QA" });
	const respostas = await Promise.all([
		gerente.post(`/api/contatos/${concorrente.id}/relacoes`, {
			contato_id: simultaneo.id,
			tipo: "conjuge",
		}),
		gerente.post(`/api/contatos/${simultaneo.id}/relacoes`, {
			contato_id: concorrente.id,
			tipo: "conjuge",
		}),
	]);
	expect(respostas.map((resposta) => resposta.status)).toEqual([200, 200]);
	expect(
		checked(await gerente.get(`/api/contatos/${concorrente.id}`), 200, contactDetailResponse).dados
			.relacoes,
	).toHaveLength(1);

	const telefones = [{ numero: "+55 83 98123-4567" }, { numero: "+55 83 3333-7788" }];
	const criados = await Promise.all(
		[1, 2].map((tentativa) =>
			gerente.post("/api/contatos", {
				nome: `Telefone simultâneo ${String(tentativa)} QA`,
				telefones,
			}),
		),
	);
	expect(criados.map((resposta) => resposta.status).sort()).toEqual([201, 409]);
});

test("ficha do imóvel não mostra ao corretor o proprietário que ele não acessa", async () => {
	const dono = await criarContato("gerente", {
		nome: "Proprietário compartilhado QA",
		privado: false,
	});
	const imovel = await novoImovel("corretor", {
		proprietarios: [{ id: dono.id, percentual: 100 }],
	});
	expect(
		(await ficha("corretor", imovel.id)).proprietarios?.map((proprietario) => proprietario.id),
	).toEqual([dono.id]);
	checked(
		await como("gerente").put(`/api/contatos/${dono.id}`, {
			nome: dono.nome,
			bloqueados: [await idDe("corretor")],
		}),
		200,
		contactWriteResponse,
	);
	expect((await ficha("corretor", imovel.id)).proprietarios).toEqual([]);
	expect(
		(await ficha("gerente", imovel.id)).proprietarios?.map((proprietario) => proprietario.id),
	).toEqual([dono.id]);
});

test("papéis vêm dos vínculos com imóveis e conflitos de identidade aparecem na ficha", async () => {
	const dono = await criarContato("gerente", { nome: "Dono com papéis QA" });
	const possuido = await novoImovel("gerente", {
		proprietarios: [{ id: dono.id, percentual: 100 }],
	});
	const captado = await novoImovel("gerente", {
		dados_complementares: { captador_contato_id: dono.id },
	});
	const detalhe = checked(
		await como("gerente").get(`/api/contatos/${dono.id}`),
		200,
		contactDetailResponse,
	).dados;
	expect(detalhe.papeis_efetivos).toEqual(["captador", "proprietario"]);
	expect(detalhe.imoveis.find((imovel) => imovel.id === possuido.id)?.papeis).toEqual([
		"proprietario",
	]);
	expect(detalhe.imoveis.find((imovel) => imovel.id === captado.id)?.papeis).toEqual(["captador"]);
	expect(detalhe.conflitos).toEqual([]);

	// Os gatilhos impedem identificadores repetidos; dados antigos podem tê-los.
	const email = `conflito.${dono.id}@example.com`;
	const outro = await criarContato("gerente", { nome: "Outro com o mesmo e-mail QA" });
	await db.query("ALTER TABLE contatos DISABLE TRIGGER USER");
	try {
		await db.query("UPDATE contatos SET email = $1 WHERE id = ANY($2)", [
			email,
			[dono.id, outro.id],
		]);
	} finally {
		await db.query("ALTER TABLE contatos ENABLE TRIGGER USER");
	}
	expect(
		checked(await como("gerente").get(`/api/contatos/${dono.id}`), 200, contactDetailResponse).dados
			.conflitos,
	).toEqual(["email"]);
});
