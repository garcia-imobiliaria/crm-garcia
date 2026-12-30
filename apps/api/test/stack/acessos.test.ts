import { expect, test } from "vitest";

import { PERFIS, siteEventInput } from "@crm/shared";
import { faker, presente } from "@crm/testing";

import { como, db, ficha, novoImovel, stack } from "../support/stack";

/** Visitante comum: um celular Android. */
const CELULAR =
	"Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Mobile Safari/537.36";

let proximoIp = 0;

/** IP próprio de cada chamada: o limite por IP é da API inteira, e os testes a compartilham. */
function novoIp(): string {
	proximoIp += 1;
	return `203.0.113.${String(proximoIp)}`;
}

/** O que o navegador de um visitante envia ao site. */
function enviar(corpo: unknown, headers: Record<string, string> = {}) {
	return stack.anonymous().request("POST", "/site/acessos", {
		body: corpo,
		headers: { "User-Agent": CELULAR, "X-Forwarded-For": novoIp(), ...headers },
	});
}

const contar = async (corpo: unknown) => {
	const resposta = await enviar(siteEventInput.parse(corpo));
	expect(resposta.status).toBe(204);
	expect(resposta.text).toBe("");
};

const visualizar = (id: string) => contar({ evento: "visualizacao", imovel_id: id });

/** Totais do site inteiro, somados. */
async function totaisDoSite() {
	const { rows } = await db.query<{ visualizacoes: number; contatos: number }>(
		"SELECT COALESCE(sum(visualizacoes),0)::int AS visualizacoes, COALESCE(sum(contatos),0)::int AS contatos FROM site_acessos_diarios",
	);
	return presente(rows[0], "totais do site");
}

const acessosDe = async (id: string) =>
	presente((await ficha("gerente", id)).acessos, "acessos do imóvel");

const noSite = () => novoImovel("gerente", { publicado_site: true });

test("visita e contato contam no imóvel e no site, para quem abre a ficha", async () => {
	const imovel = await novoImovel("gerente", { publicado_site: true, visivel_corretores: true });
	const antes = await totaisDoSite();
	expect(await acessosDe(imovel.id)).toMatchObject({
		visualizacoes: { total: 0, ultimos_30_dias: 0 },
		contatos: { total: 0, ultimos_30_dias: 0 },
	});

	await visualizar(imovel.id);
	await visualizar(imovel.id);
	await contar({ evento: "contato", imovel_id: imovel.id });
	// Um contato na página inicial não é de nenhum imóvel.
	await contar({ evento: "contato" });

	for (const perfil of PERFIS) {
		const { acessos } = await ficha(perfil, imovel.id);
		expect(acessos, perfil).toMatchObject({
			visualizacoes: { total: 2, ultimos_30_dias: 2 },
			contatos: { total: 1, ultimos_30_dias: 1 },
			desde: expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/) as string,
		});
	}
	expect(await totaisDoSite()).toEqual({
		visualizacoes: antes.visualizacoes + 2,
		contatos: antes.contatos + 2,
	});
});

test("visitas ao mesmo tempo contam todas", async () => {
	const imovel = await noSite();
	await Promise.all(Array.from({ length: 12 }, () => visualizar(imovel.id)));
	expect((await acessosDe(imovel.id)).visualizacoes.total).toBe(12);
});

test("os últimos 30 dias incluem hoje e deixam de fora o trigésimo dia atrás", async () => {
	const imovel = await noSite();
	await visualizar(imovel.id);
	await db.query(
		`INSERT INTO imovel_acessos_diarios(imovel_id,dia,visualizacoes,contatos)
		 SELECT $1, (now() AT TIME ZONE 'America/Fortaleza')::date - atras, quantas, 1
		 FROM (VALUES (29, 10), (30, 100)) AS linhas(atras, quantas)`,
		[imovel.id],
	);
	expect(await acessosDe(imovel.id)).toMatchObject({
		visualizacoes: { total: 111, ultimos_30_dias: 11 },
		contatos: { total: 2, ultimos_30_dias: 1 },
	});
});

test("imóvel fora do site, inexistente ou aberto por robô não conta", async () => {
	const antes = await totaisDoSite();
	const interno = await novoImovel("gerente", { publicado_site: false });
	await visualizar(interno.id);
	await contar({ evento: "contato", imovel_id: interno.id });
	await visualizar(faker.string.uuid());
	const imovel = await noSite();
	const robo = await enviar(
		{ evento: "visualizacao", imovel_id: imovel.id },
		{ "User-Agent": "Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)" },
	);
	expect(robo.status).toBe(204);
	expect((await acessosDe(interno.id)).visualizacoes.total).toBe(0);
	expect((await acessosDe(imovel.id)).visualizacoes.total).toBe(0);
	expect(await totaisDoSite()).toEqual(antes);
});

test("recusa o que não é um acesso e o que vem de outro site", async () => {
	const imovel = await noSite();
	for (const corpo of [
		{},
		{ evento: "visualizacao" },
		{ evento: "visualizacao", imovel_id: "1" },
		{ evento: "compra", imovel_id: imovel.id },
		{ evento: "contato", nome: "Fulano" },
	])
		expect((await enviar(corpo)).status, JSON.stringify(corpo)).toBe(400);
	// Outro site só consegue enviar texto simples sem pedir licença ao navegador.
	const deFora = await enviar(
		{ evento: "visualizacao", imovel_id: imovel.id },
		{ "Content-Type": "text/plain" },
	);
	expect(deFora.status).toBe(415);
	expect((await acessosDe(imovel.id)).visualizacoes.total).toBe(0);
});

test("um mesmo endereço para de contar depois do limite, sem travar os outros", async () => {
	const imovel = await noSite();
	const evento = { evento: "visualizacao", imovel_id: imovel.id };
	const ip = novoIp();
	const respostas = [];
	for (let lote = 0; lote < 13; lote += 1)
		respostas.push(
			...(await Promise.all(
				Array.from({ length: 25 }, () => enviar(evento, { "X-Forwarded-For": ip })),
			)),
		);
	expect(respostas.filter((resposta) => resposta.status === 429)).toHaveLength(25);
	expect((await acessosDe(imovel.id)).visualizacoes.total).toBe(300);
	expect((await enviar(evento)).status).toBe(204);
});

test("excluir o imóvel apaga a contagem dele e mantém a do site", async () => {
	const imovel = await noSite();
	await visualizar(imovel.id);
	const antes = await totaisDoSite();
	expect((await como("gerente").delete(`/api/imoveis/${imovel.id}`)).status).toBe(204);
	const { rows } = await db.query("SELECT dia FROM imovel_acessos_diarios WHERE imovel_id=$1", [
		imovel.id,
	]);
	expect(rows).toEqual([]);
	expect(await totaisDoSite()).toEqual(antes);
});
