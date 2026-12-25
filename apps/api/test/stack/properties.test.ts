import { describe, expect, test } from "vitest";

import {
	archiveListResponse,
	archiveWriteResponse,
	contactWriteResponse,
	failureEnvelope,
	galleryResponse,
	PERFIS,
	propertyCreatedResponse,
	propertyDetailResponse,
	propertyListResponse,
	propertyWriteResponse,
} from "@crm/shared";
import { buildProperty, checked, faker, item, png, presente, rawData } from "@crm/testing";

import { como, db, ficha, idDe, novoImovel } from "../support/stack";

/**
 * A lowercase marker for titles and cities, so searches only find this test's rows.
 *
 * @returns Ten random letters.
 */
const marca = () => faker.string.alpha({ length: 10, casing: "lower" });

/**
 * Lists properties as a profile sees them; fails unless the API answers 200.
 *
 * @param perfil - Profile of the seeded account.
 * @param query - Query string without `?`.
 *
 * @returns The parsed page.
 */
async function listar(perfil: Parameters<typeof como>[0], query: string) {
	return checked(await como(perfil).get(`/api/imoveis?${query}`), 200, propertyListResponse);
}

describe("cadastro", () => {
	test("cadastro, tipos importados, campos vazios, finalidade e atualização parcial", async () => {
		const corretor = como("corretor");
		const criado = await corretor.post("/api/imoveis", {
			...buildProperty({
				finalidade: "venda",
				tipo_imovel: "Apartamento Duplex",
				fotos: ["https://example.com/capa.jpg"],
			}),
			// Campos vazios e números em texto, como chegam de formulários e importações.
			quartos: "",
			area_total: "",
			area_util: "45.50",
		});
		const imovel = checked(criado, 201, propertyCreatedResponse).dados;
		expect(imovel.quartos).toBe(0);
		expect(imovel.area_total).toBeNull();
		expect(imovel.criado_por).toBe(await idDe("corretor"));
		expect((await ficha("financeiro", imovel.id)).fotos).toHaveLength(1);

		const url = `/api/imoveis/${imovel.id}`;
		checked(
			await corretor.put(url, { descricao: "Atualização", area_util: "" }),
			200,
			propertyWriteResponse,
		);
		expect((await corretor.put(url, { finalidade: "venda_aluguel" })).status).toBe(400);
		checked(
			await corretor.put(url, { finalidade: "venda_aluguel", valor_aluguel: 1500 }),
			200,
			propertyWriteResponse,
		);
		expect((await corretor.put(url, { valor_venda: -1 })).status).toBe(400);
		expect((await corretor.put(url, { criado_por: await idDe("gerente") })).status).toBe(400);
		// O painel só encaminha ids no formato UUID; a API responderia 400.
		expect((await como("administrador").get("/api/imoveis/id-invalido")).status).toBe(404);
		expect(
			(
				await corretor.post("/api/imoveis", {
					...buildProperty({ finalidade: "venda" }),
					finalidade: "venda_aluguel",
				})
			).status,
		).toBe(400);

		await db.query("UPDATE imoveis SET valor_venda = NULL WHERE id = $1", [imovel.id]);
		checked(
			await corretor.put(url, { descricao: "Preservar legado sem preço" }),
			200,
			propertyWriteResponse,
		);
	});

	test("o mesmo envio repetido, em seguida ou ao mesmo tempo, cadastra um só imóvel", async () => {
		const corretor = como("corretor");
		const cidade = marca();
		const envio = { ...buildProperty({ cidade }), id: crypto.randomUUID() };
		const respostas = await Promise.all([1, 2, 3].map(() => corretor.post("/api/imoveis", envio)));
		expect(respostas.map((resposta) => resposta.status).toSorted()).toEqual([200, 200, 201]);
		// A conexão caiu depois de gravar e a pessoa tentou de novo.
		const deNovo = checked(
			await corretor.post("/api/imoveis", envio),
			200,
			propertyCreatedResponse,
		);
		expect(deNovo).toMatchObject({ repetido: true, dados: { id: envio.id } });
		expect((await listar("corretor", `cidade=${cidade}`)).total).toBe(1);
		// Sem o id, cada envio é um cadastro, como nas importações.
		const { id: _id, ...semId } = envio;
		checked(await corretor.post("/api/imoveis", semId), 201, propertyCreatedResponse);
		expect((await listar("corretor", `cidade=${cidade}`)).total).toBe(2);
	});

	test("o id de um cadastro alheio é recusado sem mostrar nada dele, e id malformado é inválido", async () => {
		const alheio = await novoImovel("gerente", { titulo: marca() });
		for (const perfil of ["corretor", "administrador"] as const) {
			const recusa = await como(perfil).post("/api/imoveis", {
				...buildProperty(),
				id: alheio.id,
			});
			expect(recusa.status).toBe(409);
			expect(recusa.text).not.toContain(alheio.titulo);
		}
		const invalido = await como("corretor").post("/api/imoveis", { ...buildProperty(), id: "1" });
		expect(invalido.status).toBe(400);
		expect(
			(await como("corretor").put(`/api/imoveis/${alheio.id}`, { id: alheio.id })).status,
		).toBe(400);
	});

	test("cadastro avançado preserva complementos, protege notas e gera metadescrição", async () => {
		const contato = checked(
			await como("corretor").post("/api/contatos", {
				nome: "Proprietário sigiloso",
				telefone: "83999999999",
			}),
			201,
			contactWriteResponse,
		).dados;
		const imovel = await novoImovel("corretor", {
			titulo: "",
			visivel_corretores: true,
			descricao: "<b>Apartamento</b> completo",
			proprietarios: [{ id: contato.id, percentual: 100 }],
			dados_complementares: {
				aceita_permuta: true,
				uso: "residencial",
				cozinhas: 1,
				salas: 1,
				captador_id: await idDe("corretor"),
				corretor_id: await idDe("gerente"),
				observacoes_internas: "Nota privada",
			},
		});
		expect(imovel.meta_descricao_site).toBe("Apartamento completo");
		checked(
			await como("corretor").put(`/api/imoveis/${imovel.id}`, {
				dados_complementares: { esquina: true },
			}),
			200,
			propertyWriteResponse,
		);
		const meu = await ficha("corretor", imovel.id);
		expect(meu.dados_complementares?.observacoes_internas).toBe("Nota privada");
		expect(meu.dados_complementares?.aceita_permuta).toBe(true);
		expect(meu.responsaveis?.captador).toBe("corretor");
		expect(meu.qualidade).toBeDefined();

		const outro = await novoImovel("gerente", {
			visivel_corretores: true,
			dados_complementares: { observacoes_internas: "Outra nota privada" },
		});
		const publico = await como("corretor").get(`/api/imoveis/${outro.id}`);
		checked(publico, 200, propertyDetailResponse);
		expect(rawData(publico).dados_complementares).not.toHaveProperty("observacoes_internas");
		expect(
			(
				await como("corretor").put(`/api/imoveis/${outro.id}`, {
					dados_complementares: { observacoes_internas: "Ataque" },
				})
			).status,
		).toBe(403);
		expect(
			(await como("corretor").put(`/api/imoveis/${imovel.id}`, { destaque: true })).status,
		).toBe(400);
		expect(
			(
				await como("gerente").post("/api/imoveis", {
					tipo_imovel: "casa",
					finalidade: "venda",
					valor_venda: 100,
				})
			).status,
		).toBe(400);
	});

	test("ficha: campos da unidade, preferências e histórico persistem sem publicar externamente", async () => {
		const imovel = await novoImovel("corretor", {
			numero_apartamento: "1202",
			andar: 12,
			valor_condominio: 750,
		});
		const url = `/api/imoveis/${imovel.id}`;
		const alteracao = {
			tem_placa: true,
			exclusividade_captacao: true,
			exclusividade_venda: false,
			publicar_portais: true,
			mostrar_valor_site: false,
		};
		checked(await como("corretor").put(url, alteracao), 200, propertyWriteResponse);
		const salvo = await ficha("corretor", imovel.id);
		expect(salvo.andar).toBe(12);
		expect(salvo.numero_apartamento).toBe("1202");
		expect(salvo.publicar_portais).toBe(true);
		expect(salvo.historico?.some((evento) => evento.campos.includes("tem_placa"))).toBe(true);
		expect((await como("corretor").put(url, { andar: -1 })).status).toBe(400);
		expect((await como("marketing").put(url, alteracao)).status).toBe(403);
		const outro = await novoImovel("gerente", { visivel_corretores: true });
		expect(
			(await como("corretor").put(`/api/imoveis/${outro.id}`, { publicar_portais: true })).status,
		).toBe(403);
	});

	test("atributos reagem ao uso comercial e alterações incompatíveis são atômicas", async () => {
		const imovel = await novoImovel("gerente", {
			tipo_imovel: "apartamento",
			em_condominio: true,
			dados_complementares: { uso: "comercial" },
			caracteristicas: ["recepcao", "auditorio"],
		});
		expect(
			(
				await como("gerente").put(`/api/imoveis/${imovel.id}`, {
					dados_complementares: { uso: "residencial" },
				})
			).status,
		).toBe(400);
		expect((await ficha("gerente", imovel.id)).dados_complementares?.uso).toBe("comercial");
	});
});

describe("fonte única dos dados do imóvel", () => {
	/**
	 * Creates a contact as one profile.
	 *
	 * @param perfil - Profile of the seeded account that creates it.
	 * @param nome - Contact name.
	 *
	 * @returns The new contact id.
	 */
	async function contato(perfil: Parameters<typeof como>[0], nome: string): Promise<string> {
		return checked(await como(perfil).post("/api/contatos", { nome }), 201, contactWriteResponse)
			.dados.id;
	}

	/**
	 * Owner shares stored for a property, read straight from the link table.
	 *
	 * @param id - Property id.
	 *
	 * @returns `[contact id, share]` pairs sorted by contact id.
	 */
	async function vinculos(id: string): Promise<[string, number][]> {
		const { rows } = await db.query<{ contato_id: string; percentual: string }>(
			"SELECT contato_id, percentual FROM imovel_proprietarios WHERE imovel_id = $1 ORDER BY contato_id",
			[id],
		);
		return rows.map((linha) => [linha.contato_id, Number(linha.percentual)]);
	}

	test("área do terreno, situação e proprietários vão e voltam por uma única fonte", async () => {
		const [dona, dono] = [await contato("corretor", "Dona A"), await contato("corretor", "Dono B")];
		const criado = await novoImovel("corretor", {
			tipo_imovel: "terreno",
			area_terreno: 350.5,
			situacao: "em_construcao",
			proprietarios: [
				{ id: dona, percentual: 60 },
				{ id: dono, percentual: 40 },
			],
		});
		expect(criado.area_terreno).toBe("350.50");
		expect(criado.situacao).toBe("em_construcao");
		expect(await vinculos(criado.id)).toEqual(
			[
				[dona, 60],
				[dono, 40],
			].sort(),
		);

		const url = `/api/imoveis/${criado.id}`;
		const lido = await como("corretor").get(url);
		const salvo = checked(lido, 200, propertyDetailResponse).dados;
		expect(salvo.area_terreno).toBe("350.50");
		expect(salvo.situacao).toBe("em_construcao");
		expect(
			salvo.proprietarios
				?.map((proprietario) => [proprietario.id, Number(proprietario.percentual)])
				.sort(),
		).toEqual(
			[
				[dona, 60],
				[dono, 40],
			].sort(),
		);
		expect(salvo.qualidade?.pendencias.map((pendencia) => pendencia.codigo)).not.toContain(
			"proprietario",
		);
		expect(salvo.qualidade?.pendencias.map((pendencia) => pendencia.codigo)).not.toContain("area");
		for (const chave of ["area_terreno", "etapa", "proprietarios", "proprietario_id"])
			expect(rawData(lido).dados_complementares).not.toHaveProperty(chave);

		checked(
			await como("corretor").put(url, {
				area_terreno: 410,
				situacao: "pronto",
				proprietarios: [{ id: dono, percentual: 100 }],
			}),
			200,
			propertyWriteResponse,
		);
		const editado = await ficha("corretor", criado.id);
		expect(editado.area_terreno).toBe("410.00");
		expect(editado.situacao).toBe("pronto");
		expect(editado.proprietarios?.map((proprietario) => proprietario.id)).toEqual([dono]);
		expect(await vinculos(criado.id)).toEqual([[dono, 100]]);

		// Uma edição que não envia proprietários não mexe nos vínculos.
		checked(
			await como("corretor").put(url, { titulo: "Sem tocar nos donos" }),
			200,
			propertyWriteResponse,
		);
		expect(await vinculos(criado.id)).toEqual([[dono, 100]]);
		checked(await como("corretor").put(url, { proprietarios: [] }), 200, propertyWriteResponse);
		expect(await vinculos(criado.id)).toEqual([]);
		expect((await ficha("corretor", criado.id)).proprietarios).toEqual([]);
	});

	test("chaves antigas em dados complementares e valores fora da regra são recusados", async () => {
		const dono = await contato("gerente", "Dono legado");
		const imovel = await novoImovel("gerente");
		const url = `/api/imoveis/${imovel.id}`;
		for (const dados_complementares of [
			{ area_terreno: 300 },
			{ etapa: "pronto" },
			{ proprietarios: [{ id: dono, percentual: 100 }] },
			{ proprietario_id: dono },
		]) {
			expect(
				(await como("gerente").post("/api/imoveis", { ...buildProperty(), dados_complementares }))
					.status,
				JSON.stringify(dados_complementares),
			).toBe(400);
			expect(
				(await como("gerente").put(url, { dados_complementares })).status,
				JSON.stringify(dados_complementares),
			).toBe(400);
		}
		for (const invalido of [
			{ situacao: "projeto" },
			{ situacao: "construcao" },
			{ area_terreno: -1 },
			{ area_terreno: 10.555 },
			{ area_terreno: "muito" },
			{ proprietarios: [{ id: dono, percentual: 40 }] },
			{ proprietarios: [{ id: dono, percentual: 0 }] },
			{
				proprietarios: [
					{ id: dono, percentual: 50 },
					{ id: dono, percentual: 50 },
				],
			},
			{ proprietarios: [{ id: "nao-e-uuid", percentual: 100 }] },
			{ proprietarios: { id: dono, percentual: 100 } },
		])
			expect((await como("gerente").put(url, invalido)).status, JSON.stringify(invalido)).toBe(400);
		const ausente = "0f8fad5b-d9cb-469f-a165-70867728950e";
		expect(
			(await como("gerente").put(url, { proprietarios: [{ id: ausente, percentual: 100 }] }))
				.status,
		).toBe(400);
		expect(await vinculos(imovel.id)).toEqual([]);

		// O banco também recusa as chaves antigas e situações fora da lista.
		for (const chave of ["area_terreno", "etapa", "proprietarios", "proprietario_id"])
			await expect(
				db.query(
					"UPDATE imoveis SET dados_complementares = jsonb_build_object($2::text, 1) WHERE id = $1",
					[imovel.id, chave],
				),
				chave,
			).rejects.toThrow(/check constraint/);
		await expect(
			db.query("UPDATE imoveis SET situacao = 'construcao' WHERE id = $1", [imovel.id]),
		).rejects.toThrow(/check constraint/);
	});

	test("proprietários seguem a matriz de perfis e gravações simultâneas não se misturam", async () => {
		const [primeiro, segundo] = [
			await contato("gerente", "Dono G1"),
			await contato("gerente", "Dono G2"),
		];
		const doGerente = await novoImovel("gerente", { visivel_corretores: true });
		const url = `/api/imoveis/${doGerente.id}`;
		const proprietarios = [{ id: primeiro, percentual: 100 }];
		for (const perfil of ["financeiro", "marketing"] as const)
			expect((await como(perfil).put(url, { proprietarios })).status, perfil).toBe(403);
		// O corretor que não criou o imóvel não pode propor donos (dado privado).
		expect((await como("corretor").put(url, { proprietarios })).status).toBe(403);
		for (const perfil of ["administrador", "gerente"] as const)
			checked(await como(perfil).put(url, { proprietarios }), 200, propertyWriteResponse);
		expect(await vinculos(doGerente.id)).toEqual([[primeiro, 100]]);
		// Quem não é da gestão nem criou o imóvel não vê os proprietários.
		for (const perfil of ["corretor", "financeiro", "marketing"] as const)
			expect((await ficha(perfil, doGerente.id)).proprietarios ?? []).toEqual([]);
		expect(
			(
				await como("gerente").put("/api/imoveis/0f8fad5b-d9cb-469f-a165-70867728950e", {
					proprietarios,
				})
			).status,
		).toBe(404);

		const conjuntos = [
			[{ id: primeiro, percentual: 100 }],
			[
				{ id: primeiro, percentual: 30 },
				{ id: segundo, percentual: 70 },
			],
		];
		const respostas = await Promise.all(
			conjuntos.map((proprietarios) => como("gerente").put(url, { proprietarios })),
		);
		for (const resposta of respostas) checked(resposta, 200, propertyWriteResponse);
		const final = await vinculos(doGerente.id);
		expect(
			conjuntos.map((conjunto) =>
				conjunto
					.map((proprietario): [string, number] => [proprietario.id, proprietario.percentual])
					.sort(),
			),
		).toContainEqual(final);
	});
});

describe("permissões e visibilidade", () => {
	test("financeiro consulta; corretores não excluem; gestores criam/editam/excluem", async () => {
		const imovel = await novoImovel("corretor");
		const url = `/api/imoveis/${imovel.id}`;
		const financeiro = como("financeiro");
		checked(await financeiro.get("/api/imoveis"), 200, propertyListResponse);
		expect((await financeiro.post("/api/imoveis", buildProperty())).status).toBe(403);
		expect((await financeiro.put(url, { titulo: "Alterado" })).status).toBe(403);
		for (const perfil of ["financeiro", "corretor"] as const)
			expect((await como(perfil).delete(url)).status).toBe(403);
		expect((await financeiro.post(`${url}/solicitacoes-exclusao`, {})).status).toBe(403);
		for (const perfil of ["administrador", "gerente"] as const) {
			const criado = await novoImovel(perfil);
			const proprio = `/api/imoveis/${criado.id}`;
			checked(await como(perfil).put(proprio, { titulo: "Alterado" }), 200, propertyWriteResponse);
			expect((await como(perfil).delete(proprio)).status).toBe(204);
		}
	});

	test("visibilidade: lista, detalhe e pedidos respeitam proprietário e compartilhamento", async () => {
		const titulo = `Privado da gestão ${marca()}`;
		const privado = await novoImovel("gerente", { titulo, publicado_site: true });
		const url = `/api/imoveis/${privado.id}`;
		const corretor = como("corretor");
		expect((await corretor.get(url)).status).toBe(404);
		expect((await corretor.put(url, { titulo: "Não alterar" })).status).toBe(404);
		expect((await corretor.post(`${url}/solicitacoes-exclusao`, {})).status).toBe(404);
		expect((await listar("corretor", `busca=${encodeURIComponent(titulo)}`)).total).toBe(0);
		checked(
			await como("gerente").put(url, { visivel_corretores: true }),
			200,
			propertyWriteResponse,
		);
		checked(await corretor.get(url), 200, propertyDetailResponse);
		expect((await corretor.put(url, { visivel_corretores: false })).status).toBe(403);

		const proprio = await novoImovel("corretor");
		const meu = `/api/imoveis/${proprio.id}`;
		checked(await corretor.get(meu), 200, propertyDetailResponse);
		checked(await corretor.put(meu, { visivel_corretores: true }), 200, propertyWriteResponse);
		checked(
			await como("administrador").put(meu, { visivel_corretores: false }),
			200,
			propertyWriteResponse,
		);
		expect((await ficha("corretor", proprio.id)).visivel_corretores).toBe(false);
	});

	test("Marketing acessa somente campos de divulgação e fotos; arquivos privados não vazam", async () => {
		const imovel = await novoImovel("gerente", {
			logradouro: "Endereço interno",
			numero: "123",
			latitude: -7,
			longitude: -34,
		});
		const url = `/api/imoveis/${imovel.id}`;
		const marketing = como("marketing");
		const lido = await marketing.get(url);
		checked(lido, 200, propertyDetailResponse);
		const dados = rawData(lido);
		for (const campo of [
			"logradouro",
			"numero",
			"latitude",
			"longitude",
			"criado_por",
			"imobzi_id",
		])
			expect(dados).not.toHaveProperty(campo);
		expect((await marketing.post("/api/imoveis", buildProperty())).status).toBe(403);
		expect((await marketing.put(url, { titulo: "Proibido" })).status).toBe(403);
		expect((await marketing.delete(url)).status).toBe(403);
		expect((await marketing.get("/api/solicitacoes-edicao")).status).toBe(403);

		const enviado = await marketing.upload(`${url}/fotos`, png(), "image/png");
		const foto = item(checked(enviado, 201, galleryResponse).dados);
		expect((await como("corretor").get(foto.url)).status).toBe(404);
		expect((await marketing.get(foto.url)).status).toBe(200);
		checked(await marketing.delete(`${url}/fotos/${foto.id}`), 200, galleryResponse);
	});
});

describe("busca e filtros", () => {
	test("bairro e cidade são achados com ou sem acento, em imóveis e no Arquivo", async () => {
		const sufixo = marca();
		const local = { bairro: `Manaíra ${sufixo}`, cidade: `João Pessoa ${sufixo}` };
		const imovel = await novoImovel("corretor", local);
		const evento = checked(
			await como("corretor").post("/api/arquivo", {
				dados: { ...local, tipo_imovel: "terreno", finalidade: "venda", estado: "PB" },
				data_evento: "2016-06-20",
				origem: "externo",
				imovel_id: imovel.id,
			}),
			201,
			archiveWriteResponse,
		).dados;
		for (const [campo, termo] of [
			["bairro", `Manaira ${sufixo}`],
			["bairro", `MANAÍRA ${sufixo}`],
			["cidade", `Joao Pessoa ${sufixo}`],
			["cidade", `joão pessoa ${sufixo}`],
		] as const) {
			const query = `${campo}=${encodeURIComponent(termo)}`;
			expect(
				(await listar("corretor", query)).dados.map(({ id }) => id),
				query,
			).toEqual([imovel.id]);
			const arquivo = checked(
				await como("corretor").get(`/api/arquivo?periodo=todos&${query}`),
				200,
				archiveListResponse,
			);
			expect(
				arquivo.dados.map(({ id }) => id),
				query,
			).toEqual([evento.id]);
		}
		// O texto digitado continua literal: % e _ não viram curingas.
		expect(
			(await listar("corretor", `bairro=${encodeURIComponent(`Mana%ra ${sufixo}`)}`)).total,
		).toBe(0);
	});

	test("No site: Sim segue a regra da vitrine e Não é o complemento exato", async () => {
		const cidade = `No site ${marca()}`;
		const criar = async (extra: Parameters<typeof novoImovel>[1], sql?: string) => {
			const { id } = await novoImovel("gerente", {
				cidade,
				publicado_site: true,
				visivel_corretores: true,
				...extra,
			});
			// Valores que a API não grava, mas que dados importados podem ter.
			if (sql) await db.query(`UPDATE imoveis SET ${sql} WHERE id = $1`, [id]);
			return id;
		};
		const noSite = [
			await criar({ status: "disponivel" }),
			await criar({ status: "reservado" }),
			await criar({}, "ativo = NULL"),
		];
		const fora = [
			await criar({ status: "vendido" }),
			await criar({ status: "alugado" }),
			await criar({ status: "inativo" }),
			await criar({}, "ativo = FALSE"),
			await criar({ publicado_site: false }),
			await criar({}, "publicado_site = NULL"),
		];
		const ids = async (perfil: Parameters<typeof como>[0], filtro: string) =>
			(await listar(perfil, `status=todos&cidade=${encodeURIComponent(cidade)}${filtro}`)).dados
				.map(({ id }) => id)
				.sort();

		for (const perfil of PERFIS) {
			expect(await ids(perfil, "&no_site=true"), perfil).toEqual(noSite.toSorted());
			expect(await ids(perfil, "&no_site=false"), perfil).toEqual(fora.toSorted());
			expect(await ids(perfil, "&no_site="), perfil).toEqual([...noSite, ...fora].sort());
		}

		// O corretor continua sem ver o imóvel que não é dele nem está visível aos corretores.
		const reservadoAoGerente = await criar({ visivel_corretores: false });
		expect(await ids("corretor", "&no_site=true")).not.toContain(reservadoAoGerente);
		expect(await ids("gerente", "&no_site=true")).toContain(reservadoAoGerente);

		const invalido = await como("corretor").get("/api/imoveis?no_site=talvez");
		expect(checked(invalido, 400, failureEnvelope).mensagem).toBe("Filtro no_site inválido.");
	});

	test("o Arquivo não filtra por No site", async () => {
		const cidade = `Arquivo no site ${marca()}`;
		const evento = checked(
			await como("corretor").post("/api/arquivo", {
				dados: { bairro: "Centro", cidade, tipo_imovel: "casa", finalidade: "venda", estado: "PB" },
				data_evento: "2016-06-20",
				origem: "externo",
			}),
			201,
			archiveWriteResponse,
		).dados;
		const arquivo = checked(
			await como("corretor").get(
				`/api/arquivo?periodo=todos&no_site=true&cidade=${encodeURIComponent(cidade)}`,
			),
			200,
			archiveListResponse,
		);
		expect(arquivo.dados.map(({ id }) => id)).toEqual([evento.id]);
	});

	test("filtros, dupla finalidade, ordem estável, totais e paginação limitada", async () => {
		const sufixo = marca();
		const cidade = `Cidade ${sufixo}`;
		const dupla = await novoImovel("corretor", {
			titulo: `Exclusivo dupla ${sufixo}`,
			finalidade: "venda_aluguel",
			valor_aluguel: 1200,
			cidade,
		});
		await novoImovel("corretor", { status: "vendido", titulo: `Exclusivo vendido ${sufixo}` });
		const disponiveis = await listar("financeiro", "limit=1");
		expect(disponiveis.dados).toHaveLength(1);
		expect(disponiveis.total).toBeGreaterThan(1);
		expect(disponiveis.dados.every((imovel) => imovel.status === "disponivel")).toBe(true);
		const aluguel = await listar(
			"financeiro",
			`finalidade=aluguel&cidade=${encodeURIComponent(cidade)}`,
		);
		expect(aluguel.dados.map((imovel) => imovel.id)).toContain(dupla.id);
		expect((await listar("financeiro", `status=vendido&busca=${sufixo}`)).total).toBe(1);
		for (const query of [
			"page=0",
			"limit=101",
			"limit=-2",
			"page=abc",
			"page[]=1",
			"status=outro",
			"cidade[x]=y",
		])
			expect((await como("financeiro").get(`/api/imoveis?${query}`)).status, query).toBe(400);
		const vazia = await listar("financeiro", "page=999");
		expect(vazia.dados).toEqual([]);
		expect(vazia.total).toBeGreaterThan(0);

		const titulo = `Inativo legado ${sufixo}`;
		const legado = await novoImovel("corretor", { titulo });
		await db.query("UPDATE imoveis SET ativo = FALSE WHERE id = $1", [legado.id]);
		const busca = `busca=${encodeURIComponent(titulo)}`;
		expect((await listar("financeiro", busca)).total).toBe(0);
		expect((await listar("financeiro", `${busca}&status=inativo`)).total).toBe(1);
		checked(
			await como("corretor").put(`/api/imoveis/${legado.id}`, { status: "disponivel" }),
			200,
			propertyWriteResponse,
		);
		expect((await listar("financeiro", busca)).total).toBe(1);
	});

	test("busca unificada, limites do mapa e sigilo de localização", async () => {
		const sufixo = marca();
		const titulo = `Busca cartográfica ${sufixo}`;
		const dentro = await novoImovel("gerente", {
			titulo,
			finalidade: "venda",
			nome_condominio: "Boulevard Tambaú",
			numero_apartamento: "201",
			cidade: "João Pessoa",
			bairro: "Jardim Oceania",
			latitude: -7.1,
			longitude: -34.85,
			visivel_corretores: true,
		});
		const fora = await novoImovel("gerente", {
			titulo,
			latitude: -7.5,
			longitude: -35.5,
			visivel_corretores: true,
		});
		const privado = await novoImovel("gerente", { titulo, latitude: -7.1, longitude: -34.85 });
		const query = `status=todos&busca=${encodeURIComponent(`cartografica ${sufixo}`)}&south=-7.2&north=-7&west=-35&east=-34`;
		const mapa = await listar("corretor", query);
		expect(mapa.dados.map((imovel) => imovel.id)).toEqual([dentro.id]);
		expect(mapa.dados.some((imovel) => [fora.id, privado.id].includes(imovel.id))).toBe(false);
		// A lista vem do mais novo para o mais antigo; `dentro` fica na primeira página.
		for (const busca of ["Joao Pessoa venda", "Boulevard Tambau 201"]) {
			const res = await listar("gerente", `status=todos&busca=${encodeURIComponent(busca)}`);
			expect(res.dados.map((imovel) => imovel.id)).toContain(dentro.id);
		}
		expect((await como("marketing").get(`/api/imoveis?${query}`)).status).toBe(400);
		for (const consulta of [
			"north=3",
			"south=-91&north=0&west=0&east=1",
			"south=2&north=1&west=0&east=1",
			"south=x&north=0&west=0&east=1",
		])
			expect((await como("gerente").get(`/api/imoveis?${consulta}`)).status).toBe(400);
	});

	test("comparáveis por m² incluem a área do terreno e preservam modalidade e privacidade", async () => {
		const local = { cidade: `Cidade comparável ${marca()}`, bairro: "Bairro único" };
		// Sem área útil: a referência de m² usa a área do terreno.
		const terreno = {
			...local,
			tipo_imovel: "terreno",
			finalidade: "venda",
			area_util: null,
			area_total: null,
		} as const;
		const primeiro = await novoImovel("gerente", {
			...terreno,
			area_terreno: 300,
			valor_venda: 300000,
			visivel_corretores: true,
		});
		await novoImovel("gerente", {
			...terreno,
			area_terreno: 200,
			valor_venda: 400000,
			visivel_corretores: true,
		});
		await novoImovel("gerente", {
			...terreno,
			area_terreno: 100,
			valor_venda: 900000,
			visivel_corretores: false,
		});
		const comparacoes = presente((await ficha("corretor", primeiro.id)).comparacoes, "comparações");
		const venda = presente(comparacoes.venda, "comparação de venda");
		expect(Number(venda.bairro)).toBe(2000);
		expect(venda.amostra_bairro).toBe(1);
		expect(presente(comparacoes.aluguel, "comparação de aluguel").amostra_cidade).toBe(0);
	});
});

describe("finalidades", () => {
	test("sete combinações persistem e filtros individuais incluem todas as combinações", async () => {
		const cidade = `Teste finalidades ${marca()}`;
		const finalidades = [
			"venda",
			"aluguel",
			"venda_aluguel",
			"temporada",
			"venda_temporada",
			"aluguel_temporada",
			"venda_aluguel_temporada",
		] as const;
		for (const finalidade of finalidades) {
			const criado = await novoImovel("corretor", {
				finalidade,
				cidade,
				valor_aluguel: 1500,
				valor_temporada: 275.5,
			});
			const salvo = await ficha("financeiro", criado.id);
			expect(salvo.finalidade).toBe(finalidade);
			expect(Number(salvo.valor_temporada)).toBe(275.5);
		}
		const naCidade = `cidade=${encodeURIComponent(cidade)}`;
		for (const finalidade of ["venda", "aluguel", "temporada"]) {
			const resposta = await listar("financeiro", `${naCidade}&finalidade=${finalidade}&limit=2`);
			expect(resposta.total).toBe(4);
			expect(resposta.total_paginas).toBe(2);
			expect(
				resposta.dados.every((imovel) => (imovel.finalidade ?? "").split("_").includes(finalidade)),
			).toBe(true);
		}
		expect((await listar("financeiro", naCidade)).total).toBe(7);
		expect((await listar("financeiro", `${naCidade}&finalidade=venda_aluguel`)).total).toBe(1);
	});

	test("mudança para temporada é atômica, valida diária e preserva valores desmarcados", async () => {
		const criado = await novoImovel("corretor", { finalidade: "venda", valor_venda: 250000 });
		const url = `/api/imoveis/${criado.id}`;
		const corretor = como("corretor");
		expect(
			(await corretor.put(url, { finalidade: "venda_temporada", titulo: "Não salvar" })).status,
		).toBe(400);
		let salvo = await ficha("corretor", criado.id);
		expect(salvo.titulo).toBe(criado.titulo);
		expect(salvo.finalidade).toBe("venda");
		checked(
			await corretor.put(url, { finalidade: "venda_temporada", valor_temporada: 350 }),
			200,
			propertyWriteResponse,
		);
		expect((await corretor.put(url, { valor_temporada: null })).status).toBe(400);
		expect((await como("financeiro").put(url, { valor_temporada: 400 })).status).toBe(403);
		checked(await corretor.put(url, { finalidade: "temporada" }), 200, propertyWriteResponse);
		salvo = await ficha("corretor", criado.id);
		expect(Number(salvo.valor_venda)).toBe(250000);
		expect(Number(salvo.valor_temporada)).toBe(350);
		checked(await corretor.put(url, { finalidade: "venda" }), 200, propertyWriteResponse);
		expect(Number((await ficha("corretor", criado.id)).valor_temporada)).toBe(350);
		await expect(
			db.query("UPDATE imoveis SET finalidade = $1 WHERE id = $2", ["temporada_venda", criado.id]),
		).rejects.toMatchObject({ code: "23514" });
	});
});

test("erros de cadastro, lista e edição de imóvel trazem mensagem e nada interno", async () => {
	const corretor = como("corretor");
	const chaves = (texto: string) => Object.keys(JSON.parse(texto) as object).sort();
	const invalido = await corretor.post("/api/imoveis", { tipo_imovel: "casa", quartos: -1 });
	const cadastro = checked(invalido, 400, failureEnvelope);
	expect(cadastro.erros?.length).toBeGreaterThan(0);
	expect(cadastro.mensagem).toBe(cadastro.erros?.join(" "));
	const lista = checked(await corretor.get("/api/imoveis?quartos_min=abc"), 400, failureEnvelope);
	expect(lista.mensagem).toBe(lista.erros?.join(" "));
	const inexistente = await como("gerente").put(`/api/imoveis/${faker.string.uuid()}`, {
		titulo: "Não existe",
	});
	checked(inexistente, 404, failureEnvelope);
	expect(chaves(inexistente.text)).toEqual(["mensagem", "sucesso"]);
	const alheio = await novoImovel("gerente", { visivel_corretores: true });
	const visibilidade = await corretor.put(`/api/imoveis/${alheio.id}`, { publicado_site: true });
	checked(visibilidade, 403, failureEnvelope);
	expect(chaves(visibilidade.text)).toEqual(["mensagem", "sucesso"]);
	checked(
		await como("gerente").delete(`/api/imoveis/${faker.string.uuid()}`),
		404,
		failureEnvelope,
	);
});

test("mobília da vistoria é persistida e rejeita distribuição malformada", async () => {
	const sessaoGerente = como("gerente");
	const imovel = await novoImovel("corretor", { visivel_corretores: true });
	const id = imovel.id;
	const data = { "quartos:1": ["cama_casal"], "cozinhas:1": ["microondas"] };
	checked(
		await sessaoGerente.put(`/api/imoveis/${id}`, {
			dados_complementares: { vistoria_mobilia: data },
		}),
		200,
		propertyWriteResponse,
	);
	expect(
		checked(await sessaoGerente.get(`/api/imoveis/${id}`), 200, propertyDetailResponse).dados
			.dados_complementares?.vistoria_mobilia,
	).toEqual(data);
	expect(
		(
			await sessaoGerente.put(`/api/imoveis/${id}`, {
				dados_complementares: { vistoria_mobilia: { "quartos:1": "cama" } },
			})
		).status,
	).toBe(400);
	expect(
		(
			await sessaoGerente.put(`/api/imoveis/${id}`, {
				dados_complementares: { vistoria_mobilia: { "sala inválida": [] } },
			})
		).status,
	).toBe(400);
	checked(
		await sessaoGerente.put("/api/imoveis/00000000-0000-4000-8000-000000000000", {
			dados_complementares: { vistoria_mobilia: data },
		}),
		404,
		failureEnvelope,
	);
	for (const perfil of PERFIS) {
		const resposta = await como(perfil).put(`/api/imoveis/${id}`, {
			dados_complementares: { vistoria_mobilia: data },
		});
		if (["administrador", "gerente", "corretor"].includes(perfil))
			checked(resposta, 200, propertyWriteResponse);
		else checked(resposta, 403, failureEnvelope);
	}
	const updates = await Promise.all([
		sessaoGerente.put(`/api/imoveis/${id}`, { dados_complementares: { vistoria_mobilia: data } }),
		sessaoGerente.put(`/api/imoveis/${id}`, { dados_complementares: { quintais: 1 } }),
	]);
	updates.forEach((resposta) => checked(resposta, 200, propertyWriteResponse));
	const final = checked(
		await sessaoGerente.get(`/api/imoveis/${id}`),
		200,
		propertyDetailResponse,
	).dados;
	expect(final.dados_complementares?.vistoria_mobilia).toEqual(data);
	expect(final.dados_complementares?.quintais).toBe(1);
});
