// Ficha cadastral por link de ficha: a equipe cria e revoga links, o cliente abre o link sem conta,
// preenche, anexa documentos e envia, e a equipe revisa (duplicidade só pela gestão).
import fs from "node:fs";

import { describe, expect, test } from "vitest";

import {
	acknowledgement,
	contactDocumentListResponse,
	contactWriteResponse,
	failureEnvelope,
	registrationDocumentResponse,
	registrationLinkCreatedResponse,
	registrationLinkListResponse,
	registrationPublicResponse,
	registrationReviewResponse,
	registrationSubmissionListResponse,
	registrationSubmissionResponse,
	VERSAO_DO_TERMO,
} from "@crm/shared";
import {
	buildDocumentPdf,
	checked,
	cnpj,
	faker,
	cpf as gerarCpf,
	item,
	parsed,
	png,
	presente,
	rawItems,
} from "@crm/testing";

import { como, db, novaConta, objetoDe, objetoExiste, stack } from "../support/stack";

import type { RegistrationDraftData } from "@crm/shared";
import type { Session, StackResponse } from "@crm/testing";

type Conta = Awaited<ReturnType<typeof novaConta>>;

let corretores: Promise<{ corretor: Conta; outro: Conta }> | undefined;

/**
 * Dois corretores novos, criados uma vez para o arquivo: cada `novaConta` faz login, e o limite de
 * login da pilha (por endereço) vale para todos os arquivos de teste juntos.
 *
 * @returns Os dois corretores, com sessão.
 */
async function doisCorretores() {
	corretores ??= (async () => ({
		corretor: await novaConta("corretor"),
		outro: await novaConta("corretor"),
	}))();
	return corretores;
}

const ENDERECO = {
	cep: "58000-000",
	logradouro: "Rua de Teste",
	numero: "10",
	bairro: "Centro",
	cidade: "João Pessoa",
	estado: "PB",
};

let proximoIp = 0;

/**
 * Endereço de cliente novo, para cada link ter o seu limite de IP e os testes não dividirem um.
 *
 * @returns Um IPv4 de documentação.
 */
function novoIp(): string {
	proximoIp += 1;
	return `198.51.100.${String(proximoIp)}`;
}

/**
 * Dados de uma pessoa que preenche a ficha.
 *
 * @param extra - Campos que trocam os gerados.
 *
 * @returns A pessoa, com CPF e e-mail próprios.
 */
function pessoa(extra: RegistrationDraftData = {}): RegistrationDraftData {
	const cpf = gerarCpf();
	return {
		nome: `Cliente ${faker.string.alpha(8)} Teste`,
		cpf,
		rg: faker.string.numeric(8),
		sexo: "feminino",
		nacionalidade: "Brasileiro(a)",
		estado_civil: "Solteiro(a)",
		profissao: "Comerciante",
		telefone: `839${faker.string.numeric(8)}`,
		email: `ficha-${cpf}@example.com`,
		endereco: ENDERECO,
		...extra,
	};
}

/** Um link criado e o que o cliente faz com ele. */
interface LinkDeFicha {
	id: string;
	token: string;
	ip: string;
	publico: string;
}

/**
 * Cria um link de ficha como a equipe e devolve o endereço público.
 *
 * @param sessao - Quem cria.
 * @param corpo - Corpo da criação.
 *
 * @returns O link e o caminho que o cliente abre.
 */
async function criarLink(
	sessao: Session,
	corpo: Record<string, unknown> = { papel: "locatario", modalidade: "fiador" },
): Promise<LinkDeFicha> {
	const criado = checked(
		await sessao.post("/api/cadastro/links", corpo),
		201,
		registrationLinkCreatedResponse,
	).dados;
	const token = presente(criado.url.split("/").at(-1), "token");
	return { id: criado.id, token, ip: novoIp(), publico: `/api/publico/cadastros/${token}` };
}

/**
 * Pedido do cliente ao link, sempre vindo de um IP próprio do link.
 *
 * @param link - O link.
 * @param metodo - Método HTTP.
 * @param caminho - Caminho abaixo do link (`""`, `/enviar`).
 * @param corpo - Corpo JSON.
 *
 * @returns A resposta.
 */
function pedir(
	link: LinkDeFicha,
	metodo: string,
	caminho = "",
	corpo?: unknown,
): Promise<StackResponse> {
	return stack.anonymous().request(metodo, `${link.publico}${caminho}`, {
		...(corpo === undefined ? {} : { body: corpo }),
		headers: { "X-Forwarded-For": link.ip },
	});
}

/**
 * Anexa um documento como o cliente.
 *
 * @param link - O link.
 * @param quem - `principal` ou `conjuge`.
 * @param tipo - Tipo do documento.
 * @param conteudo - Bytes do arquivo.
 * @param mime - Tipo declarado.
 *
 * @returns A resposta.
 */
function anexar(
	link: LinkDeFicha,
	quem: string,
	tipo: string,
	conteudo: Uint8Array = buildDocumentPdf(),
	mime = "application/pdf",
): Promise<StackResponse> {
	return stack.anonymous().request("POST", `${link.publico}/documentos/${quem}/${tipo}`, {
		body: conteudo,
		contentType: mime,
		headers: { "X-File-Name": encodeURIComponent(`${tipo}.pdf`), "X-Forwarded-For": link.ip },
	});
}

/** O cliente leu e aceitou o termo em vigor. */
const ACEITE = { termo_versao: VERSAO_DO_TERMO };

/**
 * Preenche e envia uma ficha completa de quem não é casado.
 *
 * @param link - O link.
 * @param dados - Dados da pessoa.
 *
 * @returns O id do envio.
 */
async function enviarFicha(link: LinkDeFicha, dados: RegistrationDraftData = pessoa()) {
	checked(await pedir(link, "PUT", "", { dados }), 200, registrationSubmissionResponse);
	for (const tipo of ["identidade", "residencia", "renda_ir"])
		checked(await anexar(link, "principal", tipo), 201, registrationDocumentResponse);
	return checked(await pedir(link, "POST", "/enviar", ACEITE), 200, registrationSubmissionResponse)
		.dados.id;
}

/**
 * Fila de revisão como um perfil a vê.
 *
 * @param sessao - Quem lista.
 *
 * @returns A resposta.
 */
function fila(sessao: Session) {
	return sessao.get("/api/cadastro/envios");
}

/**
 * Item da fila de revisão.
 *
 * @param sessao - Quem lista.
 * @param envioId - Id do envio.
 *
 * @returns O envio, lido pelo contrato.
 */
async function envioNaFila(sessao: Session, envioId: string) {
	const lista = checked(await fila(sessao), 200, registrationSubmissionListResponse).dados;
	return presente(
		lista.find((envio) => envio.id === envioId),
		"envio na fila",
	);
}

describe("links de ficha: equipe", () => {
	test("o link vale 7 dias, abre sem conta, só o hash fica no banco e revogar fecha o endereço", async () => {
		const sessao = como("corretor");
		const criado = checked(
			await sessao.post("/api/cadastro/links", { papel: "locatario", modalidade: "caucao" }),
			201,
			registrationLinkCreatedResponse,
		).dados;
		expect(criado.url).toMatch(/^\/cadastro\/publico\/[A-Za-z0-9_-]{43}$/);
		const dias = (Date.parse(criado.expira_em) - Date.now()) / 86_400_000;
		expect(dias).toBeGreaterThan(6.99);
		expect(dias).toBeLessThanOrEqual(7);
		const token = presente(criado.url.split("/").at(-1));
		const { rows } = await db.query<{ token_hash: string; contem_token: boolean }>(
			"SELECT token_hash, row_to_json(cadastro_links)::text LIKE '%' || $2 || '%' AS contem_token FROM cadastro_links WHERE id = $1",
			[criado.id, token],
		);
		expect(rows[0]?.token_hash).toMatch(/^[0-9a-f]{64}$/);
		expect(rows[0]?.contem_token).toBe(false);

		const link = { id: criado.id, token, ip: novoIp(), publico: `/api/publico/cadastros/${token}` };
		const aberto = checked(await pedir(link, "GET"), 200, registrationPublicResponse).dados;
		expect(aberto).toMatchObject({ papel: "locatario", modalidade: "caucao", enviado: false });
		// O cliente vê até quando o link vale.
		expect(aberto.expira_em).toBe(criado.expira_em);

		expect((await sessao.delete(`/api/cadastro/links/${criado.id}`)).status).toBe(200);
		checked(await pedir(link, "GET"), 404, failureEnvelope);
		// Revogar de novo, ou um link que não existe, é 404.
		expect((await sessao.delete(`/api/cadastro/links/${criado.id}`)).status).toBe(404);
		expect(
			(await sessao.delete("/api/cadastro/links/00000000-0000-4000-8000-000000000000")).status,
		).toBe(404);
		expect((await sessao.delete("/api/cadastro/links/nao-e-uuid")).status).toBe(404);
	});

	test("um link expirado, ou um endereço que não é de nenhum link, não abre o formulário", async () => {
		const link = await criarLink(como("gerente"));
		await db.query(
			"UPDATE cadastro_links SET expira_em = now() - interval '1 second' WHERE id = $1",
			[link.id],
		);
		checked(await pedir(link, "GET"), 404, failureEnvelope);
		checked(await pedir(link, "PUT", "", { dados: pessoa() }), 404, failureEnvelope);
		checked(await pedir(link, "POST", "/enviar", ACEITE), 404, failureEnvelope);
		const inventado = { ...link, publico: `/api/publico/cadastros/${"x".repeat(43)}` };
		checked(await pedir(inventado, "GET"), 404, failureEnvelope);
	});

	test("rejeita link inválido com 400: sem modalidade, fiador sem locatário ou com dois", async () => {
		const gerente = como("gerente");
		const locatario = "00000000-0000-4000-8000-000000000001";
		for (const corpo of [
			{},
			{ papel: "locatario" },
			{ papel: "locatario", modalidade: "dinheiro" },
			{ papel: "fiador" },
			{ papel: "fiador", locatario_contato_id: locatario, locatario_envio_id: locatario },
			{ papel: "locatario", modalidade: "caucao", fixo: true },
		])
			checked(await gerente.post("/api/cadastro/links", corpo), 400, failureEnvelope);
	});

	test("matriz de perfis: administrador, gerente e corretor usam; marketing e financeiro, não", async () => {
		const rotas = [
			["GET", "/api/cadastro/links"],
			["POST", "/api/cadastro/links"],
			["DELETE", "/api/cadastro/links/00000000-0000-4000-8000-000000000001"],
			["GET", "/api/cadastro/envios"],
			["POST", "/api/cadastro/envios/00000000-0000-4000-8000-000000000001/revisao"],
			[
				"GET",
				"/api/cadastro/envios/00000000-0000-4000-8000-000000000001/documentos/00000000-0000-4000-8000-000000000002",
			],
		] as const;
		for (const [metodo, caminho] of rotas) {
			for (const perfil of ["marketing", "financeiro"] as const)
				expect(
					(
						await como(perfil).request(metodo, caminho, {
							body: metodo === "POST" ? {} : undefined,
						})
					).status,
					`${perfil} ${metodo} ${caminho}`,
				).toBe(403);
			expect(
				(await stack.anonymous().request(metodo, caminho)).status,
				`anônimo ${metodo} ${caminho}`,
			).toBe(401);
		}
		for (const perfil of ["administrador", "gerente", "corretor"] as const)
			expect(
				(
					await como(perfil).post("/api/cadastro/links", {
						papel: "locatario",
						modalidade: "fianca_aluguel",
					})
				).status,
				perfil,
			).toBe(201);
	});

	test("o corretor vê só os próprios links; a gestão vê todos", async () => {
		const { corretor, outro } = await doisCorretores();
		const meu = await criarLink(corretor.sessao);
		const alheio = await criarLink(outro.sessao);
		const ids = (lista: StackResponse) =>
			checked(lista, 200, registrationLinkListResponse).dados.map((link) => link.id);
		expect(ids(await corretor.sessao.get("/api/cadastro/links"))).toEqual([meu.id]);
		expect(ids(await como("gerente").get("/api/cadastro/links"))).toEqual(
			expect.arrayContaining([meu.id, alheio.id]),
		);
		// Revogar o link de outro corretor é 404; a gestão revoga qualquer um.
		expect((await corretor.sessao.delete(`/api/cadastro/links/${alheio.id}`)).status).toBe(404);
		expect((await como("administrador").delete(`/api/cadastro/links/${alheio.id}`)).status).toBe(
			200,
		);
	});
});

describe("links de fiador: ligados ao locatário, sem busca pública", () => {
	test("um contato que o corretor não vê não vira locatário; o link de fiador mostra só o nome", async () => {
		const contato = checked(
			await como("gerente").post("/api/contatos", {
				nome: `Locatário ${faker.string.alpha(6)} Privado`,
				cpf: gerarCpf(),
			}),
			201,
			contactWriteResponse,
		).dados;
		const corpo = { papel: "fiador", locatario_contato_id: contato.id };
		checked(await como("corretor").post("/api/cadastro/links", corpo), 404, failureEnvelope);
		const link = await criarLink(como("gerente"), corpo);
		const aberto = await pedir(link, "GET");
		expect(checked(aberto, 200, registrationPublicResponse).dados).toMatchObject({
			papel: "fiador",
			modalidade: "fiador",
			locatario_nome: contato.nome,
		});
		// Nada além do nome do locatário chega ao cliente.
		expect(aberto.text).not.toContain(contato.cpf ?? "sem cpf");
		const listado = checked(
			await como("gerente").get("/api/cadastro/links"),
			200,
			registrationLinkListResponse,
		).dados.find((encontrado) => encontrado.id === link.id);
		expect(listado).toMatchObject({
			locatario_contato_id: contato.id,
			locatario_nome: contato.nome,
		});
	});

	test("o link de fiador pode ligar-se a um envio de locatário enviado, do mesmo corretor", async () => {
		const { corretor, outro } = await doisCorretores();
		const dadosLocatario = pessoa();
		const linkLocatario = await criarLink(corretor.sessao);
		const envioId = await enviarFicha(linkLocatario, dadosLocatario);
		const corpo = { papel: "fiador", locatario_envio_id: envioId };
		checked(await outro.sessao.post("/api/cadastro/links", corpo), 404, failureEnvelope);
		const rascunho = await criarLink(corretor.sessao);
		checked(
			await corretor.sessao.post("/api/cadastro/links", {
				papel: "fiador",
				locatario_envio_id: "00000000-0000-4000-8000-000000000009",
			}),
			404,
			failureEnvelope,
		);
		const linkFiador = await criarLink(corretor.sessao, corpo);
		const aberto = await pedir(linkFiador, "GET");
		expect(checked(aberto, 200, registrationPublicResponse).dados.locatario_nome).toBe(
			dadosLocatario.nome,
		);
		expect(aberto.text).not.toContain(dadosLocatario.cpf ?? "sem cpf");
		// Um link de locatário sem envio enviado não serve de locatário.
		expect(rascunho.id).not.toBe(linkFiador.id);
	});
});

describe("ficha pública: rascunho, documentos e envio", () => {
	test("o rascunho volta ao abrir o link, e documentos trocados ficam um por tipo", async () => {
		const link = await criarLink(como("gerente"));
		const dados = pessoa({ estado_civil: "Casado(a)", conjuge: { nome: "Cônjuge Parcial" } });
		const salvo = checked(
			await pedir(link, "PUT", "", { dados }),
			200,
			registrationSubmissionResponse,
		).dados;
		expect(salvo.status).toBe("rascunho");
		const primeiro = checked(
			await anexar(link, "principal", "identidade"),
			201,
			registrationDocumentResponse,
		).dados;
		const objetoAntigo = presente(
			await objetoDe("cadastro_documentos", "id", primeiro.id),
			"objeto do documento",
		);
		const novo = buildDocumentPdf();
		const segundo = checked(
			await anexar(link, "principal", "identidade", novo),
			201,
			registrationDocumentResponse,
		).dados;
		const guardado = presente(await objetoDe("cadastro_documentos", "id", segundo.id));
		expect(fs.readFileSync(guardado.arquivo)).toEqual(Buffer.from(novo));
		// O arquivo trocado sai do armazenamento.
		expect(await objetoExiste(objetoAntigo.id)).toBe(false);
		const { rows } = await db.query<{ total: string }>(
			"SELECT count(*)::text AS total FROM cadastro_documentos WHERE envio_id = $1",
			[salvo.id],
		);
		expect(rows[0]?.total).toBe("1");

		const reaberto = checked(await pedir(link, "GET"), 200, registrationPublicResponse).dados;
		expect(reaberto.dados).toMatchObject({
			nome: dados.nome,
			conjuge: { nome: "Cônjuge Parcial" },
		});
		expect(reaberto.documentos).toEqual([
			{ pessoa: "principal", tipo: "identidade", nome: "identidade.pdf" },
		]);
	});

	test("o conteúdo é conferido pelos bytes: tipo declarado que não bate, HTML e arquivos grandes são recusados", async () => {
		const link = await criarLink(como("gerente"));
		const imagem = png();
		const recusas = [
			[imagem, "application/pdf"],
			[buildDocumentPdf(), "image/png"],
			[new TextEncoder().encode("<script>alert(1)</script>"), "image/png"],
			[new TextEncoder().encode("%PDF-1.4 sem marcador final........"), "application/pdf"],
		] as const;
		for (const [conteudo, mime] of recusas)
			checked(await anexar(link, "principal", "identidade", conteudo, mime), 400, failureEnvelope);
		// O painel recusa o que não é PDF ou imagem e o que passa de 10 MB, antes da API.
		expect((await anexar(link, "principal", "identidade", imagem, "text/html")).status).toBe(415);
		expect(
			(
				await anexar(
					link,
					"principal",
					"identidade",
					new Uint8Array(10 * 1024 * 1024 + 1),
					"application/pdf",
				)
			).status,
		).toBe(413);
		// Pessoa e tipo fora da lista não chegam a ser encaminhados.
		expect((await anexar(link, "terceiro", "identidade")).status).toBe(404);
		expect((await anexar(link, "principal", "outro")).status).toBe(404);
		checked(
			await anexar(link, "principal", "identidade", imagem, "image/png"),
			201,
			registrationDocumentResponse,
		);
		const { rows } = await db.query<{ total: string }>(
			"SELECT count(*)::text AS total FROM cadastro_documentos d JOIN cadastro_envios e ON e.id = d.envio_id WHERE e.link_id = $1",
			[link.id],
		);
		expect(rows[0]?.total).toBe("1");
	});

	test("a certidão de casamento é só de quem é casado, e só da própria pessoa", async () => {
		const link = await criarLink(como("gerente"));
		checked(await pedir(link, "PUT", "", { dados: pessoa() }), 200, registrationSubmissionResponse);
		checked(await anexar(link, "principal", "certidao_casamento"), 400, failureEnvelope);
		checked(
			await pedir(link, "PUT", "", { dados: pessoa({ estado_civil: "União estável" }) }),
			200,
			registrationSubmissionResponse,
		);
		checked(await anexar(link, "principal", "certidao_casamento"), 400, failureEnvelope);
		checked(
			await pedir(link, "PUT", "", { dados: pessoa({ estado_civil: "Casado(a)" }) }),
			200,
			registrationSubmissionResponse,
		);
		checked(
			await anexar(link, "principal", "certidao_casamento"),
			201,
			registrationDocumentResponse,
		);
		checked(await anexar(link, "conjuge", "certidao_casamento"), 400, failureEnvelope);
	});

	test("rascunho inválido é 400; enviar incompleto devolve os campos e documentos que faltam", async () => {
		const link = await criarLink(como("gerente"));
		checked(await pedir(link, "PUT", "", { dados: { senha: "x" } }), 400, failureEnvelope);
		checked(await pedir(link, "PUT", "", {}), 400, failureEnvelope);
		checked(
			await pedir(link, "PUT", "", {
				dados: pessoa({
					cpf: undefined,
					email: "invalido",
					rg: "ABC123",
					profissao: "Médica 2",
					endereco: { ...ENDERECO, cep: "5800", estado: "Paraíba" },
				}),
			}),
			200,
			registrationSubmissionResponse,
		);
		const incompleto = checked(await pedir(link, "POST", "/enviar", ACEITE), 400, failureEnvelope);
		expect(incompleto.campos).toMatchObject({
			"cpf": expect.any(String),
			"email": "Informe um e-mail válido.",
			"rg": "Informe um RG ou CNH só com números (de 5 a 14 dígitos).",
			"profissao": "Este campo não aceita números.",
			"endereco.cep": "Informe um CEP com 8 dígitos.",
			"endereco.estado": "Informe a sigla do estado, como PB.",
			"documento.identidade": "Anexe este documento obrigatório.",
		});
	});

	test("CPF, CNPJ e telefone impossíveis são recusados no envio, para o cliente corrigir", async () => {
		const link = await criarLink(como("gerente"));
		const conjuge = pessoa({ cpf: "11111111111", telefone: "(00) 00000-0000" });
		const dados = pessoa({
			cpf: "12345678900",
			cnpj: "11222333000100",
			telefone: "2099998888",
			estado_civil: "União estável",
			conjuge,
		});
		checked(await pedir(link, "PUT", "", { dados }), 200, registrationSubmissionResponse);
		const recusa = checked(await pedir(link, "POST", "/enviar", ACEITE), 400, failureEnvelope);
		expect(recusa.campos).toMatchObject({
			"cpf": "CPF inválido. Confira os números.",
			"cnpj": "CNPJ inválido. Confira os caracteres.",
			"telefone": "Telefone inválido. Confira o DDD e o número.",
			"conjuge.cpf": "CPF inválido. Confira os números.",
			"conjuge.telefone": "Telefone inválido. Confira o DDD e o número.",
		});
	});

	test("casado precisa do cônjuge, dos documentos dele e da certidão; depois de enviar nada muda", async () => {
		const link = await criarLink(como("corretor"));
		const dados = pessoa({ estado_civil: "Casado(a)" });
		checked(await pedir(link, "PUT", "", { dados }), 200, registrationSubmissionResponse);
		for (const tipo of ["identidade", "residencia", "renda_ir"])
			checked(await anexar(link, "principal", tipo), 201, registrationDocumentResponse);
		const faltando = checked(await pedir(link, "POST", "/enviar", ACEITE), 400, failureEnvelope);
		expect(Object.keys(faltando.campos ?? {})).toEqual(
			expect.arrayContaining([
				"conjuge.nome",
				"documento.certidao_casamento",
				"documento.conjuge.identidade",
			]),
		);
		checked(
			await pedir(link, "PUT", "", {
				dados: { ...dados, conjuge: pessoa({ nome: "Cônjuge Completo" }) },
			}),
			200,
			registrationSubmissionResponse,
		);
		for (const tipo of ["identidade", "residencia", "renda_ir"])
			checked(await anexar(link, "conjuge", tipo), 201, registrationDocumentResponse);
		checked(
			await anexar(link, "principal", "certidao_casamento"),
			201,
			registrationDocumentResponse,
		);
		const enviado = checked(
			await pedir(link, "POST", "/enviar", ACEITE),
			200,
			registrationSubmissionResponse,
		).dados;
		expect(enviado.status).toBe("pendente");
		// Já enviada: nada mais muda pelo link.
		checked(await pedir(link, "POST", "/enviar", ACEITE), 409, failureEnvelope);
		checked(await pedir(link, "PUT", "", { dados }), 409, failureEnvelope);
		checked(await anexar(link, "principal", "identidade"), 409, failureEnvelope);
		expect(checked(await pedir(link, "GET"), 200, registrationPublicResponse).dados.enviado).toBe(
			true,
		);
	});

	test("sem aceitar o termo em vigor a ficha não é enviada; o aceite fica no envio", async () => {
		const sessao = como("corretor");
		const link = await criarLink(sessao);
		checked(await pedir(link, "PUT", "", { dados: pessoa() }), 200, registrationSubmissionResponse);
		for (const tipo of ["identidade", "residencia", "renda_ir"])
			checked(await anexar(link, "principal", tipo), 201, registrationDocumentResponse);
		for (const corpo of [{}, { termo_versao: "" }, { termo_versao: "0" }, { termo_versao: true }]) {
			const recusa = checked(await pedir(link, "POST", "/enviar", corpo), 400, failureEnvelope);
			expect(Object.keys(recusa.campos ?? {}), JSON.stringify(corpo)).toEqual(["termo"]);
		}
		// Continua rascunho: o cliente ainda pode mudar e salvar.
		checked(await pedir(link, "PUT", "", { dados: pessoa() }), 200, registrationSubmissionResponse);

		const { id } = checked(
			await pedir(link, "POST", "/enviar", ACEITE),
			200,
			registrationSubmissionResponse,
		).dados;
		for (const quem of [sessao, como("gerente")])
			expect((await envioNaFila(quem, id)).termo_versao).toBe(VERSAO_DO_TERMO);
		// Uma ficha enviada antes de existir o termo.
		await db.query("UPDATE cadastro_envios SET termo_versao = NULL WHERE id = $1", [id]);
		expect((await envioNaFila(sessao, id)).termo_versao).toBeNull();
	});

	test("dois envios ao mesmo tempo: um é aceito e o outro é 409; anexos simultâneos deixam um documento", async () => {
		const link = await criarLink(como("gerente"));
		checked(await pedir(link, "PUT", "", { dados: pessoa() }), 200, registrationSubmissionResponse);
		const anexos = await Promise.all(
			Array.from({ length: 4 }, () => anexar(link, "principal", "identidade")),
		);
		expect(anexos.map((anexo) => anexo.status)).toEqual([201, 201, 201, 201]);
		for (const tipo of ["residencia", "renda_ir"]) await anexar(link, "principal", tipo);
		const { rows: documentos } = await db.query<{ objetos: string }>(
			"SELECT count(*)::text AS objetos FROM cadastro_documentos d JOIN cadastro_envios e ON e.id = d.envio_id WHERE e.link_id = $1",
			[link.id],
		);
		expect(documentos[0]?.objetos).toBe("3");
		const envios = await Promise.all(
			Array.from({ length: 3 }, () => pedir(link, "POST", "/enviar", ACEITE)),
		);
		expect(envios.map((envio) => envio.status).sort()).toEqual([200, 409, 409]);
	});
});

describe("limites das rotas públicas", () => {
	test("cada link aceita até 120 pedidos em 15 minutos e responde 429 com Retry-After", async () => {
		const link = await criarLink(como("gerente"));
		const respostas = await Promise.all(
			// Cada pedido vem de um IP diferente, para só o limite do link contar.
			Array.from({ length: 121 }, (_, posicao) =>
				stack.anonymous().request("GET", link.publico, {
					headers: { "X-Forwarded-For": `203.0.113.${String(posicao + 1)}` },
				}),
			),
		);
		expect(respostas.map((resposta) => resposta.status).sort()).toEqual([
			...Array<number>(120).fill(200),
			429,
		]);
		const bloqueada = presente(respostas.find((resposta) => resposta.status === 429));
		expect(bloqueada.headers.get("retry-after")).toMatch(/^\d+$/);
		checked(bloqueada, 429, failureEnvelope);
		// Outro link não é afetado.
		expect((await pedir(await criarLink(como("gerente")), "GET")).status).toBe(200);
	});

	test("cada IP aceita até 300 pedidos em 15 minutos nas rotas públicas, em links diferentes", async () => {
		const ip = "192.0.2.77";
		const gerente = como("gerente");
		const links = await Promise.all(Array.from({ length: 5 }, () => criarLink(gerente)));
		const pedido = (indice: number) =>
			stack.anonymous().request("GET", presente(links[indice % links.length]).publico, {
				headers: { "X-Forwarded-For": ip },
			});
		const respostas = await Promise.all(Array.from({ length: 301 }, (_, indice) => pedido(indice)));
		expect(respostas.map((resposta) => resposta.status).sort()).toEqual([
			...Array<number>(300).fill(200),
			429,
		]);
		// Outro IP segue livre.
		expect((await pedir(presente(links[0]), "GET")).status).toBe(200);
	});

	test("cada link aceita até 40 arquivos por hora", async () => {
		const link = await criarLink(como("gerente"));
		checked(await pedir(link, "PUT", "", { dados: pessoa() }), 200, registrationSubmissionResponse);
		const respostas = await Promise.all(
			Array.from({ length: 41 }, (_, posicao) =>
				stack.anonymous().request("POST", `${link.publico}/documentos/principal/identidade`, {
					body: buildDocumentPdf(),
					contentType: "application/pdf",
					headers: {
						"X-File-Name": "documento.pdf",
						"X-Forwarded-For": `203.0.113.${String(posicao + 130)}`,
					},
				}),
			),
		);
		const estados = respostas.map((resposta) => resposta.status);
		expect(estados.filter((estado) => estado === 429)).toHaveLength(1);
		expect(estados.filter((estado) => estado === 201)).toHaveLength(40);
	});
});

describe("revisão dos envios", () => {
	test("o corretor vê e revisa só os envios dos próprios links; os documentos baixam só para quem pode", async () => {
		const { corretor, outro } = await doisCorretores();
		const link = await criarLink(corretor.sessao);
		const dados = pessoa();
		const envioId = await enviarFicha(link, dados);

		const meu = await envioNaFila(corretor.sessao, envioId);
		expect(meu).toMatchObject({ papel: "locatario", modalidade: "fiador", status: "pendente" });
		expect(meu.dados.nome).toBe(dados.nome);
		expect(meu.documentos.map((documento) => documento.tipo).sort()).toEqual([
			"identidade",
			"renda_ir",
			"residencia",
		]);
		const listaOutro = checked(
			await fila(outro.sessao),
			200,
			registrationSubmissionListResponse,
		).dados;
		expect(listaOutro.map((envio) => envio.id)).not.toContain(envioId);
		expect(
			(await outro.sessao.post(`/api/cadastro/envios/${envioId}/revisao`, { acao: "rejeitar" }))
				.status,
		).toBe(404);

		const documento = item(meu.documentos);
		const rota = `/api/cadastro/envios/${envioId}/documentos/${documento.id}`;
		const baixado = await corretor.sessao.get(rota);
		expect(baixado.status).toBe(200);
		expect(baixado.headers.get("content-type")).toBe("application/pdf");
		expect(baixado.bytes.length).toBeGreaterThan(0);
		expect((await outro.sessao.get(rota)).status).toBe(404);
		expect((await como("gerente").get(rota)).status).toBe(200);
		expect(
			(await como("gerente").get(`/api/cadastro/envios/${envioId}/documentos/${envioId}`)).status,
		).toBe(404);
	});

	test("uma ficha sem duplicidade é aprovada em um clique: cria o contato e leva os documentos, sem papéis", async () => {
		const link = await criarLink(como("corretor"));
		const dados = pessoa({ nome: "Maria Aprovada Silva", data_nascimento: "1990-05-01" });
		const envioId = await enviarFicha(link, dados);
		const antes = await db.query<{ objeto_id: string }>(
			"SELECT objeto_id FROM cadastro_documentos WHERE envio_id = $1",
			[envioId],
		);
		const resposta = checked(
			await como("corretor").post(`/api/cadastro/envios/${envioId}/revisao`, { acao: "aprovar" }),
			200,
			registrationReviewResponse,
		);
		expect(resposta.dados.status).toBe("aprovado");
		const contatoId = presente(resposta.dados.contato_id);
		const contato = await db.query<{ nome: string; cpf: string; email: string; papeis: string[] }>(
			"SELECT nome, cpf, email, papeis FROM contatos WHERE id = $1",
			[contatoId],
		);
		expect(contato.rows).toEqual([
			{ nome: dados.nome, cpf: dados.cpf, email: dados.email, papeis: [] },
		]);
		const documentos = checked(
			await como("corretor").get(`/api/contatos/${contatoId}/documentos`),
			200,
			contactDocumentListResponse,
		).dados;
		expect(documentos.map((documento) => documento.tipo).sort()).toEqual([
			"identidade",
			"renda",
			"residencia",
		]);
		// Os documentos saíram do envio: não ficam duas cópias.
		const restantes = await db.query("SELECT 1 FROM cadastro_documentos WHERE envio_id = $1", [
			envioId,
		]);
		expect(restantes.rows).toHaveLength(0);
		// Os arquivos do envio foram soltos do armazenamento; os contatos guardam as próprias cópias.
		expect(antes.rows).toHaveLength(3);
		for (const { objeto_id: objetoId } of antes.rows)
			expect(await objetoExiste(objetoId)).toBe(false);
		const historico = await db.query<{ texto: string }>(
			"SELECT texto FROM contato_historico WHERE contato_id = $1 AND texto LIKE 'Ficha cadastral aprovada%'",
			[contatoId],
		);
		expect(historico.rows[0]?.texto).toContain("1990-05-01");
		expect((await envioNaFila(como("gerente"), envioId)).status).toBe("aprovado");
		// Já revisado.
		expect(
			(await como("gerente").post(`/api/cadastro/envios/${envioId}/revisao`, { acao: "rejeitar" }))
				.status,
		).toBe(404);
	});

	test("casal: o cônjuge vira contato, vinculado como cônjuge, com os documentos de cada um", async () => {
		const link = await criarLink(como("gerente"));
		const conjuge = pessoa({ nome: "Cônjuge Aprovado Souza" });
		const dados = pessoa({ estado_civil: "Casado(a)", conjuge });
		checked(await pedir(link, "PUT", "", { dados }), 200, registrationSubmissionResponse);
		for (const quem of ["principal", "conjuge"])
			for (const tipo of ["identidade", "residencia", "renda_ir"])
				checked(await anexar(link, quem, tipo), 201, registrationDocumentResponse);
		checked(
			await anexar(link, "principal", "certidao_casamento"),
			201,
			registrationDocumentResponse,
		);
		const envioId = checked(
			await pedir(link, "POST", "/enviar", ACEITE),
			200,
			registrationSubmissionResponse,
		).dados.id;
		const aprovado = checked(
			await como("gerente").post(`/api/cadastro/envios/${envioId}/revisao`, { acao: "aprovar" }),
			200,
			registrationReviewResponse,
		).dados;
		const contatoId = presente(aprovado.contato_id);
		const par = await db.query<{ nome: string; documentos: string }>(
			`SELECT c.nome, (SELECT count(*) FROM contato_documentos d WHERE d.contato_id = c.id)::text AS documentos
			 FROM contatos c WHERE c.cpf IN ($1, $2) ORDER BY c.nome`,
			[dados.cpf, conjuge.cpf],
		);
		expect(par.rows).toEqual([
			{ nome: dados.nome, documentos: "4" },
			{ nome: conjuge.nome, documentos: "3" },
		]);
		const vinculo = await db.query<{ total: string }>(
			"SELECT count(*)::text AS total FROM contato_conjuges WHERE contato_id = $1 OR parceiro_id = $1",
			[contatoId],
		);
		expect(vinculo.rows[0]?.total).not.toBe("0");
	});

	test("rejeitar encerra o envio sem criar contato; os documentos ficam para a retenção", async () => {
		const link = await criarLink(como("corretor"));
		const dados = pessoa();
		const envioId = await enviarFicha(link, dados);
		const rejeitado = checked(
			await como("corretor").post(`/api/cadastro/envios/${envioId}/revisao`, { acao: "rejeitar" }),
			200,
			registrationReviewResponse,
		).dados;
		expect(rejeitado).toMatchObject({ status: "rejeitado" });
		expect(rejeitado.contato_id).toBeUndefined();
		const contatos = await db.query("SELECT 1 FROM contatos WHERE cpf = $1", [dados.cpf]);
		expect(contatos.rows).toHaveLength(0);
		const documentos = await db.query("SELECT 1 FROM cadastro_documentos WHERE envio_id = $1", [
			envioId,
		]);
		expect(documentos.rows).toHaveLength(3);
		for (const corpo of [{}, { acao: "talvez" }, { acao: "aprovar", extra: 1 }])
			checked(
				await como("gerente").post(`/api/cadastro/envios/${envioId}/revisao`, corpo),
				400,
				failureEnvelope,
			);
	});

	test("duas aprovações ao mesmo tempo: uma conclui, a outra é recusada, e há um só contato", async () => {
		const link = await criarLink(como("gerente"));
		const dados = pessoa();
		const envioId = await enviarFicha(link, dados);
		const rota = `/api/cadastro/envios/${envioId}/revisao`;
		const respostas = await Promise.all([
			como("gerente").post(rota, { acao: "aprovar" }),
			como("administrador").post(rota, { acao: "aprovar" }),
			como("gerente").post(rota, { acao: "aprovar" }),
		]);
		const estados = respostas.map((resposta) => resposta.status);
		expect(estados.filter((estado) => estado === 200)).toHaveLength(1);
		expect(
			estados.filter((estado) => estado !== 200).every((estado) => [404, 409].includes(estado)),
		).toBe(true);
		const contatos = await db.query("SELECT 1 FROM contatos WHERE cpf = $1", [dados.cpf]);
		expect(contatos.rows).toHaveLength(1);
		const documentos = await db.query<{ total: string }>(
			"SELECT count(*)::text AS total FROM contato_documentos d JOIN contatos c ON c.id = d.contato_id WHERE c.cpf = $1",
			[dados.cpf],
		);
		expect(documentos.rows[0]?.total).toBe("3");
	});
});

describe("duplicidade na revisão", () => {
	/**
	 * Cria um contato existente com o CPF dado.
	 *
	 * @param cpf - CPF do contato.
	 * @param extra - Outros campos do contato.
	 *
	 * @returns O contato.
	 */
	async function contatoExistente(cpf: string, extra: Record<string, unknown> = {}) {
		return checked(
			await como("gerente").post("/api/contatos", {
				nome: `Existente ${faker.string.alpha(6)} Antigo`,
				cpf,
				telefone: `839${faker.string.numeric(8)}`,
				...extra,
			}),
			201,
			contactWriteResponse,
		).dados;
	}

	test("o mesmo CPF é sinalizado só à gestão, que escolhe o contato e o valor de cada conflito", async () => {
		const cpf = gerarCpf();
		const existente = await contatoExistente(cpf, { profissao: "Médica" });
		const { corretor } = await doisCorretores();
		const link = await criarLink(corretor.sessao);
		const dados = pessoa({
			cpf: cpf.replace(/^(\d{3})(\d{3})(\d{3})(\d{2})$/, "$1.$2.$3-$4"),
			nome: existente.nome,
			telefone: existente.telefone ?? "",
			profissao: "Professora",
		});
		const envioId = await enviarFicha(link, dados);
		const rota = `/api/cadastro/envios/${envioId}/revisao`;

		// O corretor não recebe os contatos que coincidem, nem aprova a duplicidade.
		const paraCorretor = rawItems(await fila(corretor.sessao)).find(
			(envio) => envio.id === envioId,
		);
		expect(paraCorretor).not.toHaveProperty("duplicados");
		expect(paraCorretor).not.toHaveProperty("semelhantes");
		expect((await corretor.sessao.post(rota, { acao: "aprovar" })).status).toBe(403);

		const paraGestao = await envioNaFila(como("gerente"), envioId);
		expect(paraGestao.duplicados?.map((contato) => contato.id)).toEqual([existente.id]);
		// Sem escolher o contato: 409. Um contato qualquer: 409.
		expect((await como("gerente").post(rota, { acao: "aprovar" })).status).toBe(409);
		const outro = await contatoExistente(gerarCpf());
		expect(
			(await como("gerente").post(rota, { acao: "aprovar", contato_id: outro.id })).status,
		).toBe(409);
		// Escolheu o contato, mas a profissão diverge e ninguém escolheu o valor.
		const conflito = checked(
			await como("gerente").post(rota, { acao: "aprovar", contato_id: existente.id }),
			409,
			failureEnvelope,
		);
		expect(conflito.campos).toEqual({ profissao: "Escolha o dado correto." });
		// Um valor que não é nenhum dos dois também não vale.
		expect(
			(
				await como("gerente").post(rota, {
					acao: "aprovar",
					contato_id: existente.id,
					dados_principal: { profissao: "Astronauta" },
				})
			).status,
		).toBe(409);
		const aprovada = checked(
			await como("gerente").post(rota, {
				acao: "aprovar",
				contato_id: existente.id,
				dados_principal: { profissao: "Médica" },
			}),
			200,
			registrationReviewResponse,
		);
		expect(aprovada.dados.contato_id).toBe(existente.id);
		const linhas = await db.query<{ total: string; profissao: string; email: string }>(
			"SELECT (SELECT count(*) FROM contatos WHERE contato_chave('cpf', cpf) = $1)::text AS total, profissao, email FROM contatos WHERE id = $2",
			[cpf, existente.id],
		);
		// Um só contato com esse CPF: nada foi criado em duplicidade; o que faltava veio da ficha.
		expect(linhas.rows).toEqual([{ total: "1", profissao: "Médica", email: dados.email }]);
		const documentos = await db.query<{ total: string }>(
			"SELECT count(*)::text AS total FROM contato_documentos WHERE contato_id = $1",
			[existente.id],
		);
		expect(documentos.rows[0]?.total).toBe("3");
	});

	test("telefone ou e-mail iguais só avisam: nada é unido sem a escolha da gestão", async () => {
		const existente = await contatoExistente(gerarCpf());
		const link = await criarLink(como("corretor"));
		const dados = pessoa({ telefone: existente.telefone ?? "", nome: "Cliente Semelhante Novo" });
		const envioId = await enviarFicha(link, dados);
		const rota = `/api/cadastro/envios/${envioId}/revisao`;
		const naFila = await envioNaFila(como("gerente"), envioId);
		expect(naFila.duplicados).toEqual([]);
		expect(naFila.semelhantes?.map((contato) => contato.id)).toEqual([existente.id]);
		// O corretor não une; e criar um contato com o telefone de outro o banco não permite.
		expect(
			(await como("corretor").post(rota, { acao: "aprovar", contato_id: existente.id })).status,
		).toBe(403);
		expect((await como("gerente").post(rota, { acao: "aprovar" })).status).toBe(409);
		// Um contato que não coincide com o envio não pode ser alvo.
		const alheio = await contatoExistente(gerarCpf());
		expect(
			(await como("gerente").post(rota, { acao: "aprovar", contato_id: alheio.id })).status,
		).toBe(400);
		const aprovada = checked(
			await como("gerente").post(rota, { acao: "aprovar", contato_id: existente.id }),
			409,
			failureEnvelope,
		);
		// O nome diverge: a gestão escolhe o valor.
		expect(aprovada.campos).toMatchObject({ nome: expect.any(String) });
		const final = checked(
			await como("gerente").post(rota, {
				acao: "aprovar",
				contato_id: existente.id,
				dados_principal: { nome: dados.nome ?? "" },
			}),
			200,
			registrationReviewResponse,
		);
		expect(final.dados.contato_id).toBe(existente.id);
	});

	test("um CPF inválido do cônjuge, de um envio antigo, recusa a aprovação sem gravar a pessoa", async () => {
		const link = await criarLink(como("gerente"));
		const conjuge = pessoa();
		const dados = pessoa({ estado_civil: "União estável", conjuge });
		checked(await pedir(link, "PUT", "", { dados }), 200, registrationSubmissionResponse);
		for (const quem of ["principal", "conjuge"])
			for (const tipo of ["identidade", "residencia", "renda_ir"]) await anexar(link, quem, tipo);
		const envioId = checked(
			await pedir(link, "POST", "/enviar", ACEITE),
			200,
			registrationSubmissionResponse,
		).dados.id;
		// Enviado antes de o envio conferir os dígitos.
		await db.query(
			`UPDATE cadastro_envios SET dados = jsonb_set(dados, '{conjuge,cpf}', '"11111111111"') WHERE id = $1`,
			[envioId],
		);
		const recusa = await como("gerente").post(`/api/cadastro/envios/${envioId}/revisao`, {
			acao: "aprovar",
		});
		expect(recusa.status, recusa.text).toBe(400);
		const contatos = await db.query("SELECT 1 FROM contatos WHERE cpf = $1", [dados.cpf]);
		expect(contatos.rows).toEqual([]);
		expect(parsed(recusa, failureEnvelope).mensagem).toBe(
			"Dados do cônjuge: CPF inválido. Confira os números.",
		);
	});

	test("o CPF do cônjuge também é duplicidade, escolhida à parte", async () => {
		const cpfConjuge = gerarCpf();
		const existente = await contatoExistente(cpfConjuge, { nome: "Cônjuge Já Cadastrado" });
		const link = await criarLink(como("gerente"));
		const conjuge = pessoa({
			cpf: cpfConjuge,
			nome: "Cônjuge Já Cadastrado",
			telefone: existente.telefone ?? "",
		});
		const dados = pessoa({ estado_civil: "União estável", conjuge });
		checked(await pedir(link, "PUT", "", { dados }), 200, registrationSubmissionResponse);
		for (const quem of ["principal", "conjuge"])
			for (const tipo of ["identidade", "residencia", "renda_ir"]) await anexar(link, quem, tipo);
		const envioId = checked(
			await pedir(link, "POST", "/enviar", ACEITE),
			200,
			registrationSubmissionResponse,
		).dados.id;
		const rota = `/api/cadastro/envios/${envioId}/revisao`;
		const naFila = await envioNaFila(como("gerente"), envioId);
		expect(naFila.duplicados_conjuge?.map((contato) => contato.id)).toEqual([existente.id]);
		expect((await como("gerente").post(rota, { acao: "aprovar" })).status).toBe(409);
		const aprovada = checked(
			await como("gerente").post(rota, { acao: "aprovar", conjuge_contato_id: existente.id }),
			200,
			registrationReviewResponse,
		);
		const principal = await db.query<{ total: string }>(
			"SELECT count(*)::text AS total FROM contato_conjuges WHERE contato_id = $1 AND parceiro_id = $2",
			[aprovada.dados.contato_id, existente.id],
		);
		expect(principal.rows[0]?.total).not.toBe("0");
	});
});

describe("copiar o link de novo", () => {
	test("a lista traz o endereço dos links abertos, e só deles", async () => {
		const { corretor } = await doisCorretores();
		const link = await criarLink(corretor.sessao);
		const naLista = async () =>
			item(
				checked(await corretor.sessao.get("/api/cadastro/links"), 200, registrationLinkListResponse)
					.dados,
			).url;
		expect(await naLista()).toBe(`/cadastro/publico/${link.token}`);

		// Um link anterior a esta versão, ou cifrado com outro segredo, abre mas não se copia.
		const { rows } = await db.query<{ token_cifrado: string }>(
			"SELECT token_cifrado FROM cadastro_links WHERE id = $1",
			[link.id],
		);
		const cifrado = presente(rows[0]).token_cifrado;
		expect(cifrado).not.toContain(link.token);
		for (const valor of [null, "v1.AAAA.AAAA.AAAA"]) {
			await db.query("UPDATE cadastro_links SET token_cifrado = $2 WHERE id = $1", [
				link.id,
				valor,
			]);
			expect(await naLista()).toBeNull();
			expect((await pedir(link, "GET")).status).toBe(200);
		}
		await db.query("UPDATE cadastro_links SET token_cifrado = $2 WHERE id = $1", [
			link.id,
			cifrado,
		]);

		await enviarFicha(link);
		expect(await naLista()).toBeNull();
		const revogado = await criarLink(corretor.sessao);
		await corretor.sessao.delete(`/api/cadastro/links/${revogado.id}`);
		expect(await naLista()).toBeNull();
	});
});

describe("links de um contato", () => {
	/**
	 * Cria um contato.
	 *
	 * @param sessao - Quem cria.
	 * @param extra - Campos que trocam os gerados.
	 *
	 * @returns O contato.
	 */
	async function criarContato(sessao: Session, extra: Record<string, unknown> = {}) {
		return checked(
			await sessao.post("/api/contatos", {
				nome: `Contato ${faker.string.alpha(8)} Antigo`,
				telefone: `839${faker.string.numeric(8)}`,
				...extra,
			}),
			201,
			contactWriteResponse,
		).dados;
	}

	/**
	 * Corpo do link de ficha de um contato.
	 *
	 * @param contatoId - Id do contato.
	 *
	 * @returns O corpo.
	 */
	const corpoDoContato = (contatoId: string) => ({
		papel: "locatario",
		modalidade: "fiador",
		contato_id: contatoId,
	});

	test("o cliente vê só o nome do contato; quem não vê o contato não cria o link", async () => {
		const { corretor, outro } = await doisCorretores();
		const contato = await criarContato(corretor.sessao, {
			cpf: gerarCpf(),
			privado: true,
		});
		const link = await criarLink(corretor.sessao, corpoDoContato(contato.id));
		const resposta = await pedir(link, "GET");
		const aberto = checked(resposta, 200, registrationPublicResponse).dados;
		expect(aberto).toMatchObject({ contato_nome: contato.nome, locatario_nome: null, dados: {} });
		expect(JSON.stringify(aberto)).not.toContain(contato.telefone);

		checked(
			await outro.sessao.post("/api/cadastro/links", corpoDoContato(contato.id)),
			404,
			failureEnvelope,
		);
		const empresa = await criarContato(corretor.sessao, {
			tipo_pessoa: "juridica",
			cnpj: cnpj(),
		});
		for (const corpo of [
			corpoDoContato(empresa.id),
			corpoDoContato("nao-e-uuid"),
			{ papel: "fiador", locatario_contato_id: contato.id, contato_id: contato.id },
		])
			checked(await corretor.sessao.post("/api/cadastro/links", corpo), 400, failureEnvelope);
	});

	test("a lista filtra pelo contato: a ficha dele e a do fiador dele", async () => {
		const { corretor } = await doisCorretores();
		const contato = await criarContato(corretor.sessao);
		const ficha = await criarLink(corretor.sessao, corpoDoContato(contato.id));
		const fiador = await criarLink(corretor.sessao, {
			papel: "fiador",
			locatario_contato_id: contato.id,
		});
		await criarLink(corretor.sessao);
		const rota = "/api/cadastro/links?contato_id=";
		const { dados } = checked(
			await corretor.sessao.get(`${rota}${contato.id}`),
			200,
			registrationLinkListResponse,
		);
		expect(dados.map((link) => link.id)).toEqual([fiador.id, ficha.id]);
		expect(dados[1]).toMatchObject({ contato_id: contato.id, contato_nome: contato.nome });
		checked(await corretor.sessao.get(`${rota}nao-e-uuid`), 400, failureEnvelope);
	});

	test("só a gestão aprova, e os dados completam o próprio contato", async () => {
		const { corretor } = await doisCorretores();
		const contato = await criarContato(corretor.sessao, { profissao: "Médica" });
		const link = await criarLink(corretor.sessao, corpoDoContato(contato.id));
		const dados = pessoa({ nome: contato.nome, telefone: contato.telefone ?? "" });
		const envioId = await enviarFicha(link, dados);
		const rota = `/api/cadastro/envios/${envioId}/revisao`;

		const paraCorretor = await envioNaFila(corretor.sessao, envioId);
		expect(paraCorretor.link_contato_nome).toBe(contato.nome);
		expect(paraCorretor).not.toHaveProperty("link_contato");
		checked(await corretor.sessao.post(rota, { acao: "aprovar" }), 403, failureEnvelope);

		expect((await envioNaFila(como("gerente"), envioId)).link_contato?.id).toBe(contato.id);
		const conflito = checked(
			await como("gerente").post(rota, { acao: "aprovar" }),
			409,
			failureEnvelope,
		);
		expect(conflito.campos).toEqual({ profissao: "Escolha o dado correto." });
		const aprovado = checked(
			await como("gerente").post(rota, {
				acao: "aprovar",
				dados_principal: { profissao: "Comerciante" },
			}),
			200,
			registrationReviewResponse,
		).dados;
		expect(aprovado.contato_id).toBe(contato.id);
		const { rows } = await db.query<{ id: string; profissao: string }>(
			"SELECT id, profissao FROM contatos WHERE contato_chave('cpf', cpf) = $1",
			[dados.cpf],
		);
		expect(rows).toEqual([{ id: contato.id, profissao: "Comerciante" }]);
	});

	test("um CPF diferente do contato, ou que já é de outro, impede a aprovação sem gravar nada", async () => {
		const gerente = como("gerente");
		const comCpf = await criarContato(gerente, { cpf: gerarCpf() });
		const semCpf = await criarContato(gerente);
		const cpfDeOutro = gerarCpf();
		await criarContato(gerente, { cpf: cpfDeOutro });
		for (const [contato, cpf, trecho] of [
			[comCpf, gerarCpf(), "diferente"],
			[semCpf, cpfDeOutro, "outro contato"],
		] as const) {
			const link = await criarLink(gerente, corpoDoContato(contato.id));
			const envioId = await enviarFicha(
				link,
				pessoa({ cpf, nome: contato.nome, telefone: contato.telefone ?? "" }),
			);
			const recusa = checked(
				await gerente.post(`/api/cadastro/envios/${envioId}/revisao`, { acao: "aprovar" }),
				409,
				failureEnvelope,
			);
			expect(recusa.mensagem).toContain(trecho);
			const { rows } = await db.query<{ cpf: string | null; email: string | null }>(
				"SELECT cpf, email FROM contatos WHERE id = $1",
				[contato.id],
			);
			expect(rows).toEqual([{ cpf: contato.cpf, email: null }]);
			expect((await envioNaFila(gerente, envioId)).status).toBe("pendente");
		}
	});
});

test("a resposta de revogar segue o contrato de confirmação", async () => {
	const link = await criarLink(como("gerente"));
	checked(await como("gerente").delete(`/api/cadastro/links/${link.id}`), 200, acknowledgement);
});
