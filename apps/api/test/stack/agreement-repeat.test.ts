import { expect, test } from "vitest";

import {
	agreementDetailResponse,
	agreementListResponse,
	agreementWriteResponse,
	contactListResponse,
	failureEnvelope,
} from "@crm/shared";
import { checked, cpf, faker, parsed, presente } from "@crm/testing";

import { como, novoImovel, stack } from "../support/stack";

import type { Session, StackResponse } from "@crm/testing";

/**
 * Party of a generated rental, fully qualified, with a new CPF.
 *
 * @param nome - Name of the person.
 * @param contatoId - Contact of the person; empty for someone not registered yet.
 *
 * @returns The party.
 */
function parte(nome: string, contatoId: string | null = null) {
	return {
		contato_id: contatoId,
		nome,
		tipo_pessoa: "fisica",
		tratamento: "feminino",
		cpf: cpf(),
		rg: "",
		orgao_expedidor: "",
		cnpj: "",
		representante: "",
		nacionalidade: "Brasileira",
		estado_civil: "solteira",
		profissao: "Professora",
		telefone: "",
		email: "",
		endereco: "Rua Teste, 20",
		conjuge: null as unknown,
	};
}

/**
 * Rental of a new property between two people who are not contacts yet.
 *
 * @param sessao - Session that owns the property.
 *
 * @returns The contract data and the unique names of the parties.
 */
async function locacao(sessao: Session) {
	const imovel = await novoImovel(sessao, { tipo_imovel: "casa", finalidade: "aluguel" });
	const sufixo = faker.string.alpha(12);
	const nomes = { locadora: `Locadora ${sufixo}`, locataria: `Locatária ${sufixo}` };
	return {
		nomes,
		dados: {
			modalidade: "locacao",
			imovel_id: imovel.id,
			titulo: `Contrato ${sufixo}`,
			garantia: "caucao",
			locadores: [parte(nomes.locadora)],
			locatarios: [parte(nomes.locataria)],
			fiadores: [] as unknown[],
			testemunhas: [],
			endereco_imovel: "Rua Exemplo, 100, João Pessoa, PB",
			descricao_imovel: "",
			uso: "Residencial",
			encargos: "",
			pagamento: "pix",
			indice_reajuste: "IGP-M",
			garantia_descricao: "",
			garantia_valor: "3000.00",
			clausula_garantia: "Caução em dinheiro.",
			clausulas: "",
			cidade_assinatura: "João Pessoa",
			inicio: "2026-10-10",
			fim: "2027-10-10",
			assinatura: "2026-10-10",
			vencimento: "2026-11-10",
			aluguel: "1500.00",
			condominio: "0",
			condominio_incluso: false,
			agua_inclusa: false,
			gas_incluso: false,
			padroes: { multa_atraso: "", juros_mensal: "", multa_rescisao: "" },
			configuracao_versao: 1,
		},
	};
}

/**
 * How many contacts the session finds by name.
 *
 * @param sessao - Session that searches.
 * @param nome - Name searched.
 *
 * @returns The total.
 */
async function quantos(sessao: Session, nome: string): Promise<number> {
	const busca = new URLSearchParams({ busca: nome }).toString();
	return checked(await sessao.get(`/api/contatos?${busca}`), 200, contactListResponse).total;
}

/**
 * Versions of a saved contract, the latest first.
 *
 * @param sessao - Session that reads it.
 * @param id - Contract id.
 *
 * @returns The version numbers.
 */
async function versoes(sessao: Session, id: string): Promise<number[]> {
	const { dados } = checked(await sessao.get(`/api/contratos/${id}`), 200, agreementDetailResponse);
	return dados.versoes.map((versao) => versao.versao);
}

/**
 * Failure body of a refused request.
 *
 * @param resposta - Response.
 * @param status - Expected status.
 *
 * @returns The failure.
 */
function recusa(resposta: StackResponse, status: number) {
	expect(resposta.status, resposta.text).toBe(status);
	return parsed(resposta, failureEnvelope);
}

test.each(["administrador", "gerente", "corretor"] as const)(
	"%s: o mesmo envio de contrato repetido abre o já salvo, sem outra versão nem contato",
	async (perfil) => {
		const sessao = como(perfil);
		const { dados, nomes } = await locacao(sessao);
		const id = crypto.randomUUID();
		const criado = checked(
			await sessao.post("/api/contratos", { id, dados }),
			201,
			agreementWriteResponse,
		);
		expect(criado.dados).toMatchObject({ id, versao: 1 });
		expect(criado.repetido).toBeUndefined();

		const repetido = checked(
			await sessao.post("/api/contratos", { id, dados: { ...dados, titulo: "Outro título" } }),
			200,
			agreementWriteResponse,
		);
		// O repetido devolve o que foi gravado antes e não altera nada.
		expect(repetido).toMatchObject({
			repetido: true,
			dados: { id, versao: 1, titulo: dados.titulo },
		});
		expect(await versoes(sessao, id)).toEqual([1]);
		expect(await quantos(sessao, nomes.locadora)).toBe(1);
		expect(await quantos(sessao, nomes.locataria)).toBe(1);
	},
);

test("dois envios iguais ao mesmo tempo criam um contrato e uma ficha de cada pessoa", async () => {
	const gerente = como("gerente");
	const { dados, nomes } = await locacao(gerente);
	const id = crypto.randomUUID();
	const respostas = await Promise.all([
		gerente.post("/api/contratos", { id, dados }),
		gerente.post("/api/contratos", { id, dados }),
	]);
	expect(respostas.map((resposta) => resposta.status).sort()).toEqual([200, 201]);
	for (const resposta of respostas)
		expect(parsed(resposta, agreementWriteResponse).dados.id).toBe(id);
	expect(await versoes(gerente, id)).toEqual([1]);
	expect(await quantos(gerente, nomes.locadora)).toBe(1);
	expect(await quantos(gerente, nomes.locataria)).toBe(1);
});

test("salvar de novo sem mudar nada não cria versão; mudar cria uma, sem repetir as pessoas", async () => {
	const gerente = como("gerente");
	const { dados, nomes } = await locacao(gerente);
	dados.locadores = [{ ...parte(nomes.locadora), conjuge: parte(`Cônjuge ${nomes.locadora}`) }];
	const { id } = checked(
		await gerente.post("/api/contratos", { dados }),
		201,
		agreementWriteResponse,
	).dados;
	// O formulário que perdeu a resposta ainda não sabe os contatos criados.
	const igual = checked(
		await gerente.put(`/api/contratos/${id}`, { dados, versao: 1 }),
		200,
		agreementWriteResponse,
	).dados;
	expect(igual.versao).toBe(1);

	const alterado = { ...dados, aluguel: "1800.00" };
	const editar = () => gerente.put(`/api/contratos/${id}`, { dados: alterado, versao: 1 });
	expect(checked(await editar(), 200, agreementWriteResponse).dados.versao).toBe(2);
	// A resposta da edição também pode se perder: a mesma edição não é "de outra pessoa".
	expect(checked(await editar(), 200, agreementWriteResponse).dados.versao).toBe(2);
	expect(await versoes(gerente, id)).toEqual([2, 1]);
	expect(
		(await gerente.put(`/api/contratos/${id}`, { dados: { ...dados, uso: "Loja" }, versao: 1 }))
			.status,
	).toBe(409);
	for (const nome of [nomes.locadora, nomes.locataria])
		expect(await quantos(gerente, nome), nome).toBe(nome === nomes.locadora ? 2 : 1);
});

test("pessoa nova com o nome de quem saiu, mas outro CPF, é outra ficha", async () => {
	const gerente = como("gerente");
	const { dados, nomes } = await locacao(gerente);
	const primeira = checked(
		await gerente.post("/api/contratos", { dados }),
		201,
		agreementWriteResponse,
	).dados;
	const segunda = checked(
		await gerente.put(`/api/contratos/${primeira.id}`, {
			dados: { ...dados, locatarios: [parte(nomes.locataria)] },
			versao: 1,
		}),
		200,
		agreementWriteResponse,
	).dados;
	expect(presente(segunda.dados.locatarios[0]).contato_id).not.toBe(
		presente(primeira.dados.locatarios[0]).contato_id,
	);
	expect(await quantos(gerente, nomes.locataria)).toBe(2);
});

test("id de contrato de outra pessoa ou já excluído responde 409 sem revelar nada; malformado, 400", async () => {
	const gerente = como("gerente"),
		corretor = como("corretor");
	const { dados } = await locacao(gerente);
	const id = crypto.randomUUID();
	checked(await gerente.post("/api/contratos", { id, dados }), 201, agreementWriteResponse);
	const { dados: doCorretor, nomes } = await locacao(corretor);
	const generica = "Não foi possível salvar o contrato. Recarregue a página e tente de novo.";
	const alheio = recusa(await corretor.post("/api/contratos", { id, dados: doCorretor }), 409);
	expect(alheio).toEqual({ sucesso: false, mensagem: generica });
	expect(await quantos(corretor, nomes.locadora)).toBe(0);

	expect((await gerente.delete(`/api/contratos/${id}?versao=1`)).status).toBe(204);
	expect(recusa(await gerente.post("/api/contratos", { id, dados }), 409).mensagem).toBe(generica);

	for (const invalido of ["abc", 7, null])
		expect(
			recusa(await gerente.post("/api/contratos", { id: invalido, dados }), 400).mensagem,
		).toBe("Identificador do contrato inválido.");
	expect((await como("marketing").post("/api/contratos", { id, dados })).status).toBe(403);
	expect((await stack.anonymous().post("/api/contratos", { id, dados })).status).toBe(401);
});

test("imóvel ocupado: diz qual é o contrato só a quem pode vê-lo", async () => {
	const gerente = como("gerente"),
		corretor = como("corretor");
	const { dados, nomes } = await locacao(corretor);
	const doCorretor = checked(
		await corretor.post("/api/contratos", { dados }),
		201,
		agreementWriteResponse,
	).dados;
	const existente = { id: doCorretor.id, titulo: doCorretor.titulo };
	for (const sessao of [corretor, gerente]) {
		const falha = recusa(
			await sessao.post("/api/contratos", {
				dados: {
					...dados,
					locadores: [parte("Nova locadora")],
					locatarios: [parte("Nova locatária")],
				},
			}),
			409,
		);
		expect(falha.mensagem).toBe(`Este imóvel já possui um contrato: ${doCorretor.titulo}.`);
		expect(falha.contrato_existente).toEqual(existente);
		expect(falha.campos).toHaveProperty("imovel_id");
	}
	expect(await quantos(gerente, nomes.locadora)).toBe(1);

	// Imóvel que o corretor vê, com contrato feito pela gestão.
	const { dados: outro } = await locacao(corretor);
	const daGestao = checked(
		await gerente.post("/api/contratos", { dados: outro }),
		201,
		agreementWriteResponse,
	).dados;
	const resposta = await corretor.post("/api/contratos", {
		dados: {
			...outro,
			locadores: [parte("Outra locadora")],
			locatarios: [parte("Outra locatária")],
		},
	});
	const oculto = recusa(resposta, 409);
	expect(oculto.mensagem).toBe("Este imóvel já possui um contrato. Procure a gestão.");
	expect(oculto.contrato_existente).toBeUndefined();
	expect(resposta.text).not.toContain(daGestao.id);
	expect(resposta.text).not.toContain(daGestao.titulo);
	expect(
		checked(await corretor.get("/api/contratos"), 200, agreementListResponse).dados.some(
			(contrato) => contrato.id === daGestao.id,
		),
	).toBe(false);
});
