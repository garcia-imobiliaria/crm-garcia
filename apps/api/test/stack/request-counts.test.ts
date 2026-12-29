import { expect, test } from "vitest";

import {
	createdIdResponse,
	editRequestListResponse,
	failureEnvelope,
	propertyDetailResponse,
	propertyWriteResponse,
	requestCountsResponse,
	reviewResponse,
	seenResponse,
} from "@crm/shared";
import { checked, faker } from "@crm/testing";

import { como, ficha, novaConta, novoImovel } from "../support/stack";

type Perfil = Parameters<typeof como>[0];

/**
 * Numbers of the requests a profile sees in the menu.
 *
 * @param perfil - Profile that asks.
 *
 * @returns Waiting requests and new decisions, by kind.
 */
async function contagens(perfil: Perfil) {
	return checked(await como(perfil).get("/api/solicitacoes/contagens"), 200, requestCountsResponse)
		.dados;
}

/**
 * Sends one edit request and one deletion request as the corretor.
 *
 * @returns The ids of both requests.
 */
async function pedir() {
	const imovel = await novoImovel("gerente", { visivel_corretores: true });
	const edicao = checked(
		await como("corretor").put(`/api/imoveis/${imovel.id}`, { titulo: "Título a decidir" }),
		202,
		propertyWriteResponse,
	);
	if (!("pendente" in edicao)) throw new Error("A edição não virou pedido.");
	const exclusao = checked(
		await como("corretor").post(`/api/imoveis/${imovel.id}/solicitacoes-exclusao`, {}),
		201,
		createdIdResponse,
	).dados.id;
	return { edicao: edicao.solicitacao_id, exclusao };
}

/**
 * Refuses a request as the gerente.
 *
 * @param tipo - Kind of request.
 * @param id - Request id.
 */
async function recusar(tipo: "edicao" | "exclusao", id: string): Promise<void> {
	checked(
		await como("gerente").post(`/api/solicitacoes-${tipo}/${id}/revisao`, {
			decisao: "negar",
			motivo: "Falta documento.",
		}),
		200,
		reviewResponse,
	);
}

test("a gestão conta o que espera decisão; o corretor, também as decisões que ainda não viu", async () => {
	const [gestaoAntes, corretorAntes] = [await contagens("gerente"), await contagens("corretor")];
	const pedidos = await pedir();
	expect(await contagens("administrador")).toEqual({
		edicao: { pendentes: gestaoAntes.edicao.pendentes + 1, novas: 0 },
		exclusao: { pendentes: gestaoAntes.exclusao.pendentes + 1, novas: 0 },
	});
	expect(await contagens("corretor")).toEqual({
		edicao: {
			pendentes: corretorAntes.edicao.pendentes + 1,
			novas: corretorAntes.edicao.novas,
		},
		exclusao: {
			pendentes: corretorAntes.exclusao.pendentes + 1,
			novas: corretorAntes.exclusao.novas,
		},
	});

	await recusar("edicao", pedidos.edicao);
	await recusar("exclusao", pedidos.exclusao);
	expect(await contagens("gerente")).toEqual(gestaoAntes);
	expect(await contagens("corretor")).toEqual({
		edicao: {
			pendentes: corretorAntes.edicao.pendentes,
			novas: corretorAntes.edicao.novas + 1,
		},
		exclusao: {
			pendentes: corretorAntes.exclusao.pendentes,
			novas: corretorAntes.exclusao.novas + 1,
		},
	});
	for (const perfil of ["marketing", "financeiro"] as const)
		checked(await como(perfil).get("/api/solicitacoes/contagens"), 403, failureEnvelope);
});

test("ver a lista marca só as decisões daquela página, uma vez, e só as do próprio corretor", async () => {
	const primeiro = await pedir();
	const segundo = await pedir();
	await recusar("edicao", primeiro.edicao);
	await recusar("exclusao", primeiro.exclusao);
	await recusar("edicao", segundo.edicao);
	const antes = await contagens("corretor");

	// O pedido ainda pendente vai junto e não muda: a decisão dele precisa aparecer depois.
	const vistas = checked(
		await como("corretor").post("/api/solicitacoes-edicao/vistas", { ids: [primeiro.edicao] }),
		200,
		seenResponse,
	);
	expect(vistas.dados.vistas).toBe(1);
	const exclusoes = checked(
		await como("corretor").post("/api/solicitacoes-exclusao/vistas", {
			ids: [primeiro.exclusao, segundo.exclusao],
		}),
		200,
		seenResponse,
	);
	expect(exclusoes.dados.vistas).toBe(1);
	expect(await contagens("corretor")).toEqual({
		edicao: { ...antes.edicao, novas: antes.edicao.novas - 1 },
		exclusao: { ...antes.exclusao, novas: antes.exclusao.novas - 1 },
	});

	// A decisão de outra pessoa não é marcada, nem conta para quem não a pediu.
	const { sessao: outra } = await novaConta("corretor");
	const alheia = checked(
		await outra.post("/api/solicitacoes-edicao/vistas", { ids: [segundo.edicao] }),
		200,
		seenResponse,
	);
	expect(alheia.dados.vistas).toBe(0);
	expect(
		checked(await outra.get("/api/solicitacoes/contagens"), 200, requestCountsResponse).dados,
	).toEqual({ edicao: { pendentes: 0, novas: 0 }, exclusao: { pendentes: 0, novas: 0 } });
	expect((await contagens("corretor")).edicao.novas).toBe(antes.edicao.novas - 1);

	const lerVistoEm = async () =>
		checked(
			await como("corretor").get("/api/solicitacoes-edicao?status=negada"),
			200,
			editRequestListResponse,
		).dados.find((solicitacao) => solicitacao.id === primeiro.edicao)?.visto_em;
	const vistoEm = await lerVistoEm();
	expect(vistoEm).toBeTruthy();
	const repetida = checked(
		await como("corretor").post("/api/solicitacoes-edicao/vistas", { ids: [primeiro.edicao] }),
		200,
		seenResponse,
	);
	expect(repetida.dados.vistas).toBe(0);
	expect(await lerVistoEm()).toBe(vistoEm);

	await recusar("exclusao", segundo.exclusao);
	expect((await contagens("corretor")).exclusao.novas).toBe(antes.exclusao.novas);
});

test("marcar como vistas: só o corretor, com uma lista de ids válida", async () => {
	for (const tipo of ["edicao", "exclusao"]) {
		const rota = `/api/solicitacoes-${tipo}/vistas`;
		for (const perfil of ["gerente", "administrador", "marketing", "financeiro"] as const)
			checked(await como(perfil).post(rota, { ids: [faker.string.uuid()] }), 403, failureEnvelope);
		const demais = Array.from({ length: 101 }, () => faker.string.uuid());
		for (const corpo of [{}, { ids: [] }, { ids: "todos" }, { ids: ["1"] }, { ids: demais }])
			checked(await como("corretor").post(rota, corpo), 400, failureEnvelope);
		const desconhecida = checked(
			await como("corretor").post(rota, { ids: [faker.string.uuid()] }),
			200,
			seenResponse,
		);
		expect(desconhecida.dados.vistas).toBe(0);
	}
});

test("a ficha diz ao corretor o que já espera decisão; aos outros perfis, nada", async () => {
	const imovel = await novoImovel("gerente", { visivel_corretores: true });
	const { sessao: outro } = await novaConta("corretor");
	const daFicha = async (sessao: ReturnType<typeof como>) =>
		checked(await sessao.get(`/api/imoveis/${imovel.id}`), 200, propertyDetailResponse).dados
			.pedidos_pendentes;
	expect(await daFicha(como("corretor"))).toEqual({ edicao: false, exclusao: false });

	const edicao = checked(
		await como("corretor").put(`/api/imoveis/${imovel.id}`, { titulo: "Em espera" }),
		202,
		propertyWriteResponse,
	);
	checked(
		await como("corretor").post(`/api/imoveis/${imovel.id}/solicitacoes-exclusao`, {}),
		201,
		createdIdResponse,
	);
	expect(await daFicha(como("corretor"))).toEqual({ edicao: true, exclusao: true });
	// A alteração é de cada corretor; a exclusão é uma só por imóvel.
	expect(await daFicha(outro)).toEqual({ edicao: false, exclusao: true });
	for (const perfil of ["gerente", "administrador", "marketing", "financeiro"] as const)
		expect(await ficha(perfil, imovel.id)).not.toHaveProperty("pedidos_pendentes");

	if (!("pendente" in edicao)) throw new Error("A edição não virou pedido.");
	await recusar("edicao", edicao.solicitacao_id);
	expect(await daFicha(como("corretor"))).toEqual({ edicao: false, exclusao: true });
});
