import { expect, test } from "vitest";

import {
	agreementDetailResponse,
	agreementWriteResponse,
	contactDetailResponse,
	contactListResponse,
	failureEnvelope,
} from "@crm/shared";
import { checked, cpf, faker, parsed, presente } from "@crm/testing";

import { como, db, novoImovel } from "../support/stack";

import type { Session, StackResponse } from "@crm/testing";

/** CPF com o último dígito errado, como ficou em contratos antigos. */
const CPF_ERRADO = "529.982.247-24";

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
			testemunhas: [] as { nome: string; cpf: string }[],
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
 * Põe um CPF errado na inquilina de um contrato gravado e o tira da ficha dela, como nos contratos
 * salvos antes da conferência.
 *
 * @param id - Contrato.
 * @param contatoId - Contato da inquilina.
 */
async function comCpfAntigo(id: string, contatoId: string) {
	for (const [tabela, chave] of [
		["contratos", "id"],
		["contrato_versoes", "contrato_id"],
	])
		await db.query(
			`UPDATE ${tabela} SET dados = jsonb_set(dados, '{locatarios,0,cpf}', to_jsonb($2::text)) WHERE ${chave} = $1`,
			[id, CPF_ERRADO],
		);
	await db.query("UPDATE contatos SET cpf = NULL WHERE id = $1", [contatoId]);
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

test.each([
	["locadores.0.cpf", "CPF", { cpf: CPF_ERRADO }],
	["locadores.0.telefone", "Telefone", { telefone: "(00) 99999-0000" }],
	["locadores.0.cnpj", "CNPJ", { tipo_pessoa: "juridica", cnpj: "11222333000180" }],
	["locadores.0.conjuge.cpf", "CPF", { conjuge: { ...parte("Cônjuge"), cpf: "111.111.111-11" } }],
] as const)(
	"contrato novo recusa %s errado no próprio campo e não grava nada",
	async (campo, rotulo, extra) => {
		const corretor = como("corretor");
		const { dados, nomes } = await locacao(corretor);
		const falha = recusa(
			await corretor.post("/api/contratos", {
				dados: { ...dados, locadores: [{ ...parte(nomes.locadora), ...extra }] },
			}),
			400,
		);
		expect(Object.keys(falha.campos ?? {})).toEqual([campo]);
		expect(falha.mensagem).toContain(`: ${rotulo} inválido.`);
		expect(await quantos(corretor, nomes.locadora)).toBe(0);
		expect(await quantos(corretor, nomes.locataria)).toBe(0);
		// O imóvel continua livre.
		checked(await corretor.post("/api/contratos", { dados }), 201, agreementWriteResponse);
	},
);

test("fiador, testemunha e locação externa seguem a mesma conferência; vazio continua aceito", async () => {
	const gerente = como("gerente");
	const { dados } = await locacao(gerente);
	const { campos } = recusa(
		await gerente.post("/api/contratos", {
			dados: {
				...dados,
				garantia: "fiador",
				fiadores: [{ ...parte("Fiador"), cpf: CPF_ERRADO }],
				testemunhas: [{ nome: "Testemunha", cpf: "123" }],
			},
		}),
		400,
	);
	expect(Object.keys(campos ?? {}).sort()).toEqual(["fiadores.0.cpf", "testemunhas.0.cpf"]);

	const vazios = {
		...dados,
		locatarios: [{ ...presente(dados.locatarios[0]), cpf: "" }],
		testemunhas: [{ nome: "Testemunha", cpf: "" }],
	};
	checked(await gerente.post("/api/contratos", { dados: vazios }), 201, agreementWriteResponse);
});

test("contrato antigo com CPF errado: edita, não copia o número e só gera o documento depois de corrigido", async () => {
	const gerente = como("gerente");
	const { dados, nomes } = await locacao(gerente);
	const criado = checked(
		await gerente.post("/api/contratos", { dados }),
		201,
		agreementWriteResponse,
	).dados;
	const url = `/api/contratos/${criado.id}`;
	const contatoId = presente(criado.dados.locatarios[0]).contato_id ?? "";
	await comCpfAntigo(criado.id, contatoId);
	const pendencia = `Corrija o CPF de ${nomes.locataria}.`;
	const cpfDaFicha = async () =>
		checked(await gerente.get(`/api/contatos/${contatoId}`), 200, contactDetailResponse).dados.cpf;

	expect(checked(await gerente.get(url), 200, agreementDetailResponse).dados.pendencias).toEqual([
		pendencia,
	]);
	expect(recusa(await gerente.get(`${url}/baixar/docx`), 422).mensagem).toBe(pendencia);

	const [locataria] = dados.locatarios;
	const comNumero = (numero: string, aluguel: string) => ({
		...dados,
		aluguel,
		locatarios: [{ ...presente(locataria), contato_id: contatoId, cpf: numero }],
	});
	const editado = checked(
		await gerente.put(url, { dados: comNumero(CPF_ERRADO, "1800.00"), versao: 1 }),
		200,
		agreementWriteResponse,
	).dados;
	expect(editado).toMatchObject({ versao: 2, pendencias: [pendencia] });
	expect((await cpfDaFicha()) ?? "").toBe("");

	// A versão anterior abre como era; a atual espera a correção.
	expect((await gerente.get(`${url}/baixar/docx?versao=1`)).status).toBe(200);
	expect((await gerente.get(`${url}/baixar/docx?versao=2`)).status).toBe(422);

	// Trocar por outro número errado é alterar.
	expect(
		recusa(
			await gerente.put(url, { dados: comNumero("529.982.247-23", "1800.00"), versao: 2 }),
			400,
		).campos,
	).toHaveProperty(["locatarios.0.cpf"]);

	const certo = cpf();
	const corrigido = checked(
		await gerente.put(url, { dados: comNumero(certo, "1800.00"), versao: 2 }),
		200,
		agreementWriteResponse,
	).dados;
	expect(corrigido).toMatchObject({ versao: 3, pendencias: [] });
	expect((await gerente.get(`${url}/baixar/docx`)).status).toBe(200);
	expect(await cpfDaFicha()).toBe(certo);
});

test("locação externa antiga com CPF errado não tem pendência, mas um número novo errado é recusado", async () => {
	const gerente = como("gerente");
	const { dados } = await locacao(gerente);
	const criado = checked(
		await gerente.post("/api/contratos", { dados }),
		201,
		agreementWriteResponse,
	).dados;
	const { locadores, locatarios } = criado.dados;
	await comCpfAntigo(criado.id, presente(locatarios[0]).contato_id ?? "");
	const externa = {
		...dados,
		externo: true,
		locadores,
		locatarios: [{ ...presente(locatarios[0]), cpf: CPF_ERRADO }],
	};
	const url = `/api/contratos/${criado.id}`;
	const salva = checked(
		await gerente.put(url, { dados: externa, versao: 1 }),
		200,
		agreementWriteResponse,
	).dados;
	expect(salva).toMatchObject({ versao: 2, pendencias: [] });
	expect(
		recusa(
			await gerente.put(url, {
				dados: { ...externa, locadores: [{ ...presente(locadores[0]), cpf: "123" }] },
				versao: 2,
			}),
			400,
		).campos,
	).toHaveProperty(["locadores.0.cpf"]);
});
