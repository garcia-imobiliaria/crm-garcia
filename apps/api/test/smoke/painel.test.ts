// Smoke do painel compilado (next start) + API + PostgreSQL num schema descartável.
// Requer `bun run build` antes. Cobre sessão, cookies, CSRF, páginas e permissões por HTTP.
import assert from "node:assert/strict";

import { afterAll, beforeAll, expect, test, vi } from "vitest";

import email from "@crm/domain/src/comum/email";
import { configLogin } from "@crm/domain/src/usuarios/configLogin";
import {
	archiveWriteResponse,
	closingResponse,
	contactDocumentCreatedResponse,
	contactWriteResponse,
	createdIdResponse,
	editRequestListResponse,
	featureCatalogResponse,
	galleryResponse,
	olxFeedResponse,
	propertyCreatedResponse,
	propertyDetailResponse,
	propertyWriteResponse,
} from "@crm/shared";
import { checked, item, readResponse, SENHA_TESTE } from "@crm/testing";

import { subirAmbiente } from "../support/ambiente";

import type { Perfil } from "@crm/shared";

import type { Ambiente } from "../support/ambiente";

let ambiente: Ambiente;
let base = "";

beforeAll(async () => {
	ambiente = await subirAmbiente();
	base = ambiente.base;
}, 180_000);

afterAll(async () => {
	await ambiente.encerrar();
});

interface OpcoesChamada {
	cookie?: string;
	method?: string;
	body?: Record<string, unknown>;
	origin?: string;
}

async function chamar(
	caminho: string,
	{ cookie, method = "GET", body, origin = base }: OpcoesChamada = {},
) {
	if (caminho === "/api/imoveis" && method === "POST" && body)
		body = {
			logradouro: "Rua de Teste",
			bairro: "Centro",
			cidade: "João Pessoa",
			estado: "PB",
			cep: "58010000",
			...body,
		};
	return fetch(`${base}${caminho}`, {
		method,
		redirect: "manual",
		headers: {
			"Origin": origin,
			"Content-Type": "application/json",
			...(cookie ? { Cookie: cookie } : {}),
		},
		...(body !== undefined ? { body: JSON.stringify(body) } : {}),
	});
}
async function login(perfil: string) {
	const resposta = await chamar("/api/login", {
		method: "POST",
		body: { email: `${perfil}@teste.example`, senha: SENHA_TESTE },
	});
	assert.equal(resposta.status, 200);
	// O token só viaja no cookie HttpOnly.
	expect((await readResponse(resposta)).json).not.toHaveProperty("token");
	const cookie = resposta.headers.get("set-cookie") ?? "";
	assert.match(cookie, /HttpOnly/i);
	assert.match(cookie, /SameSite=strict/i);
	return item(cookie.split(";"));
}
async function verificarRedirecionamento(resposta: Response, destino: string) {
	if (resposta.status === 307) {
		assert.equal(resposta.headers.get("location"), destino);
		return;
	}
	// Com loading.js, o Next pode transmitir o shell antes de emitir o redirect.
	assert.equal(resposta.status, 200);
	const html = await resposta.text();
	assert.ok(
		html.includes("NEXT_REDIRECT") && html.includes(destino),
		"A página deve redirecionar sem renderizar conteúdo protegido.",
	);
}

test("painel compilado: sessão, cookies, CSRF, páginas, permissões e revisão", async () => {
	const telaLogin = await (await chamar("/login")).text();
	for (const texto of [
		"garcia-logo-simples.png",
		"Mostrar senha",
		"Termos e condições de uso",
		"Política de Privacidade",
		"ENTRAR",
		"/esqueci-senha",
		'placeholder="E-mail"',
		'placeholder="Senha"',
	])
		assert.ok(telaLogin.includes(texto), texto);
	assert.ok(!telaLogin.includes('type="checkbox"'));
	assert.equal((await chamar("/garcia-logo-simples.png")).status, 200);
	assert.equal((await chamar("/api/login/config")).status, 200);
	for (const url of ["/esqueci-senha", "/redefinir-senha"])
		assert.equal((await chamar(url)).status, 200);
	assert.equal(
		(
			await chamar("/api/esqueci-senha", {
				method: "POST",
				origin: "https://outra.example",
				body: { email: "corretor@teste.example" },
			})
		).status,
		403,
	);
	assert.equal(
		(
			await chamar("/api/redefinir-senha", {
				method: "POST",
				body: { token: "invalido", senha: "Nova-senha-123" },
			})
		).status,
		400,
	);
	assert.equal(
		(
			await chamar("/api/login", {
				method: "POST",
				body: { email: "corretor@teste.example", senha: SENHA_TESTE },
			})
		).status,
		200,
	);
	for (const url of ["/", "/imovel/novo", "/usuarios/novo", "/solicitacoes-exclusao"]) {
		await verificarRedirecionamento(await chamar(url), "/login");
	}
	assert.equal(
		(
			await chamar("/api/login", {
				method: "POST",
				origin: "https://outra-origem.example",
				body: {},
			})
		).status,
		403,
	);
	assert.equal((await chamar("/api/imoveis")).status, 401);
	const cookies: Record<Perfil, string> = {
		administrador: await login("administrador"),
		gerente: await login("gerente"),
		corretor: await login("corretor"),
		financeiro: await login("financeiro"),
		marketing: await login("marketing"),
	};
	const catalogo = await chamar("/api/caracteristicas", { cookie: cookies.financeiro });
	assert.equal(checked(await readResponse(catalogo), 200, featureCatalogResponse).dados.length, 85);
	const criado = await chamar("/api/imoveis", {
		cookie: cookies.corretor,
		method: "POST",
		body: {
			titulo: "Casa com jardim para teste",
			tipo_imovel: "Casa de Condomínio",
			finalidade: "venda_aluguel",
			valor_venda: 450000,
			valor_aluguel: 2400,
			quartos: "",
			area_util: "92.50",
			cidade: "Juazeiro do Norte",
			estado: "CE",
			em_condominio: true,
			nome_condominio: "Residencial de teste",
			caracteristicas: ["suite_master", "churrasqueira_privativa", "churrasqueira_condominio"],
		},
	});
	const imovel = checked(await readResponse(criado), 201, propertyCreatedResponse).dados;
	const compartilhado = await chamar("/api/imoveis", {
		method: "POST",
		cookie: cookies.gerente,
		body: {
			titulo: "Apartamento com varanda no Bessa",
			tipo_imovel: "apartamento",
			finalidade: "venda",
			valor_venda: 680000,
			bairro: "Bessa",
			cidade: "João Pessoa",
			estado: "PB",
			visivel_corretores: true,
		},
	});
	const imovelCompartilhado = checked(
		await readResponse(compartilhado),
		201,
		propertyCreatedResponse,
	).dados;
	const pedidoEdicao = await chamar(`/api/imoveis/${imovelCompartilhado.id}`, {
		method: "PUT",
		cookie: cookies.corretor,
		body: {
			valor_venda: 650000,
			descricao: "Apartamento com varanda ampla e vista para o mar. Visitas mediante agendamento.",
		},
	});
	const edicaoPendente = checked(await readResponse(pedidoEdicao), 202, propertyWriteResponse);
	assert.ok("pendente" in edicaoPendente, "A edição de terceiro deve virar pedido.");
	const pedidoId = edicaoPendente.solicitacao_id;
	const pedidosHtml = await (
		await chamar("/solicitacoes-edicao", { cookie: cookies.gerente })
	).text();
	assert.ok(pedidosHtml.includes("ALTERAÇÃO PROPOSTA"));
	assert.ok(pedidosHtml.includes("680.000"));
	const marketingHtml = await (await chamar("/", { cookie: cookies.marketing })).text();
	assert.ok(!marketingHtml.includes('href="/imovel/novo"'));
	assert.ok(!marketingHtml.includes('href="/solicitacoes-edicao"'));
	await verificarRedirecionamento(
		await chamar("/solicitacoes-edicao", { cookie: cookies.marketing }),
		"/?aviso=sem-permissao",
	);
	const png = Buffer.from(
		"iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aXioAAAAASUVORK5CYII=",
		"base64",
	);
	const uploadUrl = `${base}/api/imoveis/${imovel.id}/fotos`;
	assert.equal(
		(
			await fetch(uploadUrl, {
				method: "POST",
				headers: {
					"Origin": "https://outra.example",
					"Cookie": cookies.corretor,
					"Content-Type": "image/png",
				},
				body: png,
			})
		).status,
		403,
	);
	const envioFoto = await fetch(uploadUrl, {
		method: "POST",
		headers: { "Origin": base, "Cookie": cookies.corretor, "Content-Type": "image/png" },
		body: png,
	});
	const fotoLocal = item(checked(await readResponse(envioFoto), 201, galleryResponse).dados);
	assert.equal((await chamar(fotoLocal.url)).status, 401);
	const imagemLocal = await chamar(fotoLocal.url, { cookie: cookies.corretor });
	assert.equal(imagemLocal.status, 200);
	assert.deepEqual(Buffer.from(await imagemLocal.arrayBuffer()), png);
	const galeriaHtml = await (
		await chamar(`/imovel/${imovel.id}`, { cookie: cookies.corretor })
	).text();
	assert.ok(galeriaHtml.includes("Editar mídia"));
	const midiaHtml = await (
		await chamar(`/imovel/${imovel.id}/midia`, { cookie: cookies.corretor })
	).text();
	assert.ok(midiaHtml.includes("Adicionar fotos"));
	assert.match(midiaHtml, /<button[^>]*>Adicionar fotos<\/button>/);
	assert.match(midiaHtml, /<input[^>]*hidden=""[^>]*aria-label="Selecionar fotos"/);
	await chamar(`/api/imoveis/${imovel.id}`, {
		cookie: cookies.gerente,
		method: "PUT",
		body: { publicar_portais: true },
	});
	const olx = await chamar("/api/integracoes/grupo-olx", { cookie: cookies.gerente });
	assert.ok(
		checked(await readResponse(olx), 200, olxFeedResponse).dados.imoveis.some(
			(item) => item.id === imovel.id,
		),
	);
	const olxPagina = await (
		await chamar("/integracoes/grupo-olx", { cookie: cookies.gerente })
	).text();
	assert.ok(olxPagina.includes("Conferir características"));
	assert.ok(olxPagina.includes("Baixar XML para revisão"));
	assert.equal(
		(await chamar("/api/integracoes/grupo-olx", { cookie: cookies.corretor })).status,
		403,
	);
	await verificarRedirecionamento(
		await chamar("/integracoes/grupo-olx", { cookie: cookies.corretor }),
		"/?aviso=sem-permissao",
	);

	assert.ok(galeriaHtml.includes(fotoLocal.url));
	const pdf = Buffer.from("%PDF-1.4\n1 0 obj<</Type/Catalog>>endobj\n%%EOF");
	const envioDocumento = await fetch(
		`${base}/api/imoveis/${imovel.id}/documentos?tipo=ficha_cadastral`,
		{
			method: "POST",
			headers: {
				"Origin": base,
				"Cookie": cookies.corretor,
				"Content-Type": "application/pdf",
				"X-File-Name": encodeURIComponent("Ficha de teste.pdf"),
			},
			body: pdf,
		},
	);
	const documentoId = checked(await readResponse(envioDocumento), 201, createdIdResponse).dados.id;
	const documentoBaixado = await chamar(`/api/documentos/${documentoId}`, {
		cookie: cookies.corretor,
	});
	assert.equal(documentoBaixado.status, 200);
	assert.ok(documentoBaixado.headers.get("content-disposition")?.includes("attachment"));
	assert.deepEqual(Buffer.from(await documentoBaixado.arrayBuffer()), pdf);
	assert.equal(
		(await chamar(`/api/documentos/${documentoId}`, { cookie: cookies.marketing })).status,
		404,
	);
	const evento = await chamar("/api/arquivo", {
		cookie: cookies.gerente,
		method: "POST",
		body: {
			dados: {
				tipo_imovel: "terreno",
				finalidade: "venda",
				bairro: "Centro",
				cidade: "João Pessoa",
				estado: "PB",
			},
			data_evento: "2020-06-15",
			origem: "externo",
		},
	});
	const arquivoId = checked(await readResponse(evento), 201, archiveWriteResponse).dados.id;
	assert.equal((await chamar(`/arquivo/${arquivoId}`, { cookie: cookies.gerente })).status, 200);
	assert.equal((await chamar("/api/opcoes-cadastro", { cookie: cookies.gerente })).status, 200);
	const novoFechamento = await chamar("/api/imoveis", {
		cookie: cookies.gerente,
		method: "POST",
		body: {
			titulo: "Negócio para fechamento",
			tipo_imovel: "casa",
			finalidade: "venda",
			valor_venda: 350000,
		},
	});
	const imovelFechamento = checked(
		await readResponse(novoFechamento),
		201,
		propertyCreatedResponse,
	).dados;
	const fichaFechamento = await (
		await chamar(`/imovel/${imovelFechamento.id}`, { cookie: cookies.gerente })
	).text();
	assert.ok(fichaFechamento.includes("Registrar fechamento"));
	const fechamento = await chamar(`/api/imoveis/${imovelFechamento.id}/fechamento`, {
		cookie: cookies.gerente,
		method: "POST",
		body: {
			modalidade: "venda",
			data_evento: "2026-01-20",
			valor: 340000,
			atualizado_em: imovelFechamento.atualizado_em,
		},
	});
	const eventoFechamento = checked(await readResponse(fechamento), 201, closingResponse);
	assert.equal(
		(await chamar(`/arquivo/${eventoFechamento.evento_id}`, { cookie: cookies.gerente })).status,
		200,
	);
	const historicoFechamento = checked(
		await readResponse(
			await chamar(`/api/imoveis/${imovelFechamento.id}`, { cookie: cookies.gerente }),
		),
		200,
		propertyDetailResponse,
	);
	assert.equal(historicoFechamento.dados.fechamentos?.length, 1);
	assert.equal(historicoFechamento.dados.status, "vendido");

	const novoContato = await chamar("/api/contatos", {
		cookie: cookies.gerente,
		method: "POST",
		body: {
			nome: "Marina Almeida · teste",
			telefone: "(83) 98888-2211",
			email: "marina@teste.example",
		},
	});
	const contatoId = checked(await readResponse(novoContato), 201, contactWriteResponse).dados.id;
	assert.equal(
		(
			await chamar("/api/contatos", {
				cookie: cookies.gerente,
				method: "POST",
				body: { nome: "Duplicado teste", telefone: "+55 83 98888 2211" },
			})
		).status,
		409,
	);
	assert.equal(
		(
			await chamar(`/api/contatos/${contatoId}/vinculos`, {
				cookie: cookies.gerente,
				method: "POST",
				body: { imovel_id: imovelCompartilhado.id, papel: "inquilino" },
			})
		).status,
		200,
	);
	assert.equal(
		(
			await chamar(`/api/contatos/${contatoId}/historico`, {
				cookie: cookies.gerente,
				method: "POST",
				body: { texto: "Contato de demonstração: visita combinada com a equipe." },
			})
		).status,
		201,
	);
	// Documento e foto do contato atravessam o painel como arquivos, sem cache.
	const documentosContato = `/api/contatos/${contatoId}/documentos`;
	const envioDocumentoContato = await fetch(`${base}${documentosContato}?tipo=identidade`, {
		method: "POST",
		headers: {
			"Origin": base,
			"Cookie": cookies.gerente,
			"Content-Type": "application/pdf",
			"X-File-Name": "Documento-teste.pdf",
		},
		body: pdf,
	});
	assert.equal(envioDocumentoContato.status, 201);
	const documentoContatoId = checked(
		await readResponse(envioDocumentoContato),
		201,
		contactDocumentCreatedResponse,
	).dados.id;
	const fotoContato = png;
	const fotoUrl = `/api/contatos/${contatoId}/foto`;
	assert.equal(
		(
			await fetch(base + fotoUrl, {
				method: "PUT",
				headers: { "Origin": base, "Cookie": cookies.gerente, "Content-Type": "image/png" },
				body: fotoContato,
			})
		).status,
		200,
	);
	const fotoLida = await chamar(fotoUrl, { cookie: cookies.gerente });
	assert.equal(fotoLida.status, 200);
	assert.deepEqual(Buffer.from(await fotoLida.arrayBuffer()), fotoContato);
	assert.equal((await chamar(fotoUrl)).status, 401);
	const documentoContatoLido = await chamar(`${documentosContato}/${documentoContatoId}`, {
		cookie: cookies.gerente,
	});
	assert.equal(documentoContatoLido.status, 200);
	assert.equal(documentoContatoLido.headers.get("cache-control"), "no-store");
	assert.deepEqual(Buffer.from(await documentoContatoLido.arrayBuffer()), pdf);
	assert.equal(
		(await chamar(`${documentosContato}/${documentoContatoId}`, { cookie: cookies.marketing }))
			.status,
		403,
	);
	assert.equal((await chamar(`${documentosContato}/${documentoContatoId}`)).status, 401);
	assert.equal(
		(
			await chamar(`${documentosContato}/${documentoContatoId}`, {
				cookie: cookies.gerente,
				method: "DELETE",
				origin: "https://outro.example",
			})
		).status,
		403,
	);
	const contatosHtml = await (
		await chamar("/contatos?tipo=recentes", { cookie: cookies.gerente })
	).text();
	assert.ok(contatosHtml.includes("Marina Almeida"));
	assert.ok(contatosHtml.includes("Recentes"));
	const listaContatosHtml = await (await chamar("/contatos", { cookie: cookies.gerente })).text();
	assert.ok(listaContatosHtml.includes("Nenhum contato selecionado"));
	assert.ok(listaContatosHtml.includes("crm-contacts-split"));
	// Bandeiras do seletor de país vêm do pacote country-flag-icons, servidas pelo painel.
	for (const pais of ["BR", "AR", "DE", "US", "PT", "JP"]) {
		const bandeira = await chamar(`/flags/${pais}.svg`);
		assert.equal(bandeira.status, 200, pais);
		assert.equal(bandeira.headers.get("content-type"), "image/svg+xml");
	}
	assert.equal((await chamar("/flags/XX.svg")).status, 404);
	const novoContatoHtml = await (
		await chamar("/contatos/novo", { cookie: cookies.gerente })
	).text();
	for (const texto of [
		"Nome completo",
		"Conta bancária",
		"Tipo de chave",
		"Foto do contato",
		"Adicionar Documento",
		"Contato privado",
	])
		assert.ok(novoContatoHtml.includes(texto), texto);
	const contatoHtml = await (
		await chamar(`/contatos/${contatoId}`, { cookie: cookies.gerente })
	).text();
	assert.ok(contatoHtml.includes("Imóveis vinculados"));
	assert.ok(contatoHtml.includes("Contato de demonstração"));
	await verificarRedirecionamento(
		await chamar("/contatos", { cookie: cookies.marketing }),
		"/?aviso=sem-permissao",
	);
	const gestaoHtml = await (await chamar("/administracao", { cookie: cookies.gerente })).text();
	assert.ok(gestaoHtml.includes("Gerente"));
	assert.ok(gestaoHtml.includes("Revisar solicitações de alteração"));
	assert.ok(!gestaoHtml.includes('href="/usuarios"'));
	const adminHtml = await (
		await chamar("/administracao", { cookie: cookies.administrador })
	).text();
	assert.ok(adminHtml.includes('href="/usuarios"'));
	const novoArquivoHtml = await (
		await chamar("/imovel/novo?tipo=arquivo", { cookie: cookies.gerente })
	).text();
	assert.match(novoArquivoHtml, /<option value="sim" selected="">Imóvel para arquivo/);
	const arquivoHtml = await (
		await chamar(`/arquivo/${arquivoId}`, { cookie: cookies.gerente })
	).text();
	assert.ok(arquivoHtml.includes("Registro histórico protegido"));
	assert.ok(!arquivoHtml.includes("Editar evento histórico"));
	const formHtml = await (await chamar("/imovel/novo", { cookie: cookies.gerente })).text();
	assert.ok(formHtml.includes("Título do anúncio (100)"));
	assert.ok(formHtml.includes("crm-publication-switches"));
	assert.ok(!formHtml.includes("Cônjuge"));
	const pendencias = checked(
		await readResponse(
			await chamar("/api/solicitacoes-edicao?status=todos", { cookie: cookies.gerente }),
		),
		200,
		editRequestListResponse,
	);
	if (pendencias.dados.find((pedido) => pedido.id === pedidoId)?.status === "pendente") {
		assert.equal(
			(
				await chamar(`/api/solicitacoes-edicao/${pedidoId}/revisao`, {
					method: "POST",
					cookie: cookies.gerente,
					body: { decisao: "aprovar" },
				})
			).status,
			200,
		);
	}
	const excluirFoto = await chamar(`/api/imoveis/${imovel.id}/fotos/${fotoLocal.id}`, {
		method: "DELETE",
		cookie: cookies.corretor,
	});
	assert.equal(excluirFoto.status, 200);
	assert.equal((await chamar(fotoLocal.url, { cookie: cookies.corretor })).status, 404);
	const principal = await chamar("/", { cookie: cookies.administrador });
	assert.equal(principal.status, 200);
	assert.match(await principal.text(), /Casa com jardim para teste/);
	for (const url of [
		`/imovel/${imovel.id}`,
		`/imovel/${imovel.id}/editar`,
		"/imovel/novo",
		"/usuarios/novo",
		"/solicitacoes-exclusao",
	]) {
		assert.equal((await chamar(url, { cookie: cookies.administrador })).status, 200, url);
	}
	const detalhe = await (await chamar(`/imovel/${imovel.id}`, { cookie: cookies.corretor })).text();
	for (const texto of ["Churrasqueira", "Churrasqueira", "Suíte master", "Residencial de teste"])
		assert.ok(detalhe.includes(texto), texto);
	const editar = await (
		await chamar(`/imovel/${imovel.id}/editar`, { cookie: cookies.corretor })
	).text();
	assert.match(editar, /Atributos do imóvel/);
	// A edição deve devolver a seleção persistida nos inputs, não só no payload RSC.
	assert.ok(
		(editar.match(/type="checkbox"[^>]*checked=""/g) ?? []).length >= 3,
		"Seleções devem aparecer marcadas ao reabrir a edição.",
	);
	const incompatibilidade = await chamar(`/api/imoveis/${imovel.id}`, {
		cookie: cookies.corretor,
		method: "PUT",
		body: { tipo_imovel: "casa" },
	});
	assert.equal(incompatibilidade.status, 400);
	const corrigido = await chamar(`/api/imoveis/${imovel.id}`, {
		cookie: cookies.corretor,
		method: "PUT",
		body: { em_condominio: false, caracteristicas: ["suite_master", "churrasqueira_privativa"] },
	});
	assert.equal(corrigido.status, 200);
	const reaberto = checked(
		await readResponse(await chamar(`/api/imoveis/${imovel.id}`, { cookie: cookies.corretor })),
		200,
		propertyDetailResponse,
	);
	assert.equal(reaberto.dados.em_condominio, false);
	assert.deepEqual(reaberto.dados.caracteristicas.sort(), [
		"churrasqueira_privativa",
		"suite_master",
	]);
	const financeiro = await chamar("/", { cookie: cookies.financeiro });
	assert.equal(financeiro.status, 200);
	assert.ok(!(await financeiro.text()).includes("+ Novo Imóvel"));
	await verificarRedirecionamento(
		await chamar("/imovel/novo", { cookie: cookies.financeiro }),
		"/?aviso=sem-permissao",
	);
	assert.equal(
		(
			await chamar(`/api/imoveis/${imovel.id}`, {
				cookie: cookies.financeiro,
				method: "PUT",
				body: { titulo: "Proibido" },
			})
		).status,
		403,
	);
	assert.equal(
		(
			await chamar(`/api/imoveis/${imovel.id}`, {
				cookie: cookies.corretor,
				method: "PUT",
				body: { area_total: "", descricao: "Descrição atualizada" },
			})
		).status,
		200,
	);
	const pedido = await chamar(`/api/imoveis/${imovel.id}/solicitacoes-exclusao`, {
		cookie: cookies.corretor,
		method: "POST",
		body: { motivo: "Teste de aprovação" },
	});
	const idPedido = checked(await readResponse(pedido), 201, createdIdResponse).dados.id;
	assert.equal(
		(
			await chamar(`/api/solicitacoes-exclusao/${idPedido}/revisao`, {
				cookie: cookies.gerente,
				method: "POST",
				body: { decisao: "negar", motivo: "Falta documento." },
			})
		).status,
		200,
	);
	const invalida = await chamar("/api/imoveis", { cookie: "crm_sessao=invalida" });
	assert.equal(invalida.status, 401);
	assert.match(invalida.headers.get("set-cookie") ?? "", /Max-Age=0/i);
	const temporada = await chamar("/api/imoveis", {
		cookie: cookies.corretor,
		method: "POST",
		body: {
			titulo: "Temporada diária teste",
			tipo_imovel: "casa",
			finalidade: "temporada",
			valor_temporada: 275.5,
			valor_venda: 999999,
		},
	});
	const idTemporada = checked(await readResponse(temporada), 201, propertyCreatedResponse).dados.id;
	const paginaTemporada = await (
		await chamar(`/imovel/${idTemporada}`, { cookie: cookies.financeiro })
	).text();
	assert.ok(paginaTemporada.includes("/diária"));
	assert.ok(paginaTemporada.includes("275,50"));
	assert.ok(!paginaTemporada.includes("Venda:"));
	const listaTemporada = await (
		await chamar("/?finalidade=temporada", { cookie: cookies.corretor })
	).text();
	assert.ok(listaTemporada.includes("Temporada diária teste"));
	assert.ok(!listaTemporada.includes("Casa com jardim para teste"));
	assert.equal(
		(
			await chamar(`/api/imoveis/${idTemporada}`, {
				cookie: cookies.corretor,
				method: "PUT",
				body: { finalidade: "venda_aluguel_temporada", valor_aluguel: 2000 },
			})
		).status,
		200,
	);
	const editarTemporada = await (
		await chamar(`/imovel/${idTemporada}/editar`, { cookie: cookies.corretor })
	).text();
	assert.ok((editarTemporada.match(/type="checkbox"[^>]*checked=""/g) ?? []).length >= 3);
	assert.ok(editarTemporada.includes('value="275,50"'));
	let tokenRecuperacao: string | undefined;
	const configurado = vi.spyOn(email, "configurado").mockReturnValue(true);
	const envio = vi.spyOn(email, "enviarRecuperacao").mockImplementation(async (endereco, token) => {
		assert.equal(endereco, "corretor@teste.example");
		tokenRecuperacao = token;
	});
	try {
		const pedidoSenha = await chamar("/api/esqueci-senha", {
			method: "POST",
			body: { email: "corretor@teste.example" },
		});
		assert.equal(pedidoSenha.status, 200);
		assert.ok(tokenRecuperacao);
		assert.ok(!(await pedidoSenha.text()).includes(tokenRecuperacao));
		const redefinida = await chamar("/api/redefinir-senha", {
			cookie: cookies.corretor,
			method: "POST",
			body: { token: tokenRecuperacao, senha: "Nova-senha-web-123" },
		});
		assert.equal(redefinida.status, 200);
		assert.match(redefinida.headers.get("set-cookie") ?? "", /Max-Age=0/i);
		assert.equal((await chamar("/api/me", { cookie: cookies.corretor })).status, 401);
		const novoLogin = await chamar("/api/login", {
			method: "POST",
			body: {
				email: "corretor@teste.example",
				senha: "Nova-senha-web-123",
				aceite_legal: true,
				versao_legal: configLogin().versao,
			},
		});
		assert.equal(novoLogin.status, 200);
		assert.match(novoLogin.headers.get("set-cookie") ?? "", /HttpOnly/i);
	} finally {
		configurado.mockRestore();
		envio.mockRestore();
	}
	const sair = await chamar("/api/logout", { cookie: cookies.administrador, method: "POST" });
	assert.equal(sair.status, 200);
	assert.match(sair.headers.get("set-cookie") ?? "", /Max-Age=0/i);
});
