import assert from "node:assert/strict";

import { test } from "vitest";

import { item } from "@crm/testing";

import { prepararFeed, prepararImovel } from "../src/services/grupoOlx";

const config = { nome: "Imobiliária & Teste", email: "publico@example.com" };
const base = {
	id: "123",
	codigo_referencia: "IMV-123",
	titulo: "Apartamento de teste",
	descricao:
		"Apartamento amplo, próximo à praia, com ambientes bem iluminados e excelente localização.",
	tipo_imovel: "apartamento",
	finalidade: "venda_aluguel",
	status: "disponivel",
	ativo: true,
	publicar_portais: true,
	valor_venda: "520000.75",
	valor_aluguel: "2300.50",
	area_util: "75.30",
	quartos: 2,
	banheiros: 2,
	suites: 1,
	vagas_garagem: 1,
	logradouro: "Rua A & B",
	numero: "100",
	cidade: "João Pessoa",
	bairro: "Centro",
	estado: "PB",
	cep: "58010000",
	fotos: Array.from({ length: 5 }, (_, n) => ({
		url: `https://fotos.example.com/${n}.jpg`,
		titulo: 'Sala "luz"',
	})),
	caracteristicas: [
		{ codigo: "piscina_condominio", nome: "Piscina", categoria: "condominio" },
		{ codigo: "sofa", nome: "Sofá", categoria: "imovel" },
	],
	dados_complementares: { uso: "residencial", observacoes_internas: "SEGREDO" },
	proprietarios: [{ nome: "PROPRIETARIO_SECRETO" }],
};
test("VRSync mantém venda e aluguel, escapa XML e preserva todas as características", () => {
	const r = prepararFeed([base], config);
	assert.equal(r.exportavel, true);
	assert.ok(r.xml);
	assert.equal(item(r.imoveis).erros.length, 0);
	for (const trecho of [
		"<TransactionType>Sale/Rent</TransactionType>",
		'<ListPrice currency="BRL">520000</ListPrice>',
		'<RentalPrice currency="BRL" period="Monthly">2300</RentalPrice>',
		"<Feature>Pool</Feature>",
		"No imóvel: Sofá.",
		"No condomínio: Piscina.",
		"Rua A &amp; B",
		'caption="Sala &quot;luz&quot;"',
		'displayAddress="Neighborhood"',
	])
		assert.ok(r.xml.includes(trecho), trecho);
	assert.ok(!r.xml.includes("SEGREDO"));
	assert.ok(!r.xml.includes("PROPRIETARIO_SECRETO"));
	assert.equal((r.xml.match(/primary="true"/g) ?? []).length, 1);
	assert.equal(item(item(r.imoveis).mapeamento, 1).destino, null);
	assert.ok(item(r.imoveis).avisos.length);
});
test("nenhum arquivo parcial é liberado quando um selecionado tem problema", () => {
	const r = prepararFeed([base, { ...base, id: "2", codigo_referencia: "2", cep: "123" }], config);
	assert.equal(r.exportavel, false);
	assert.equal(r.xml, null);
	assert.ok(item(r.imoveis, 1).erros.some((e) => e.includes("CEP")));
	assert.equal(prepararFeed([base], {}).xml, null);
	assert.equal(prepararFeed([], config).xml, null);
});
test("status e preferência respeitados; mensal e diária não se sobrepõem silenciosamente", () => {
	const r = prepararFeed(
		[
			base,
			...["vendido", "alugado", "inativo"].map((status) => ({ ...base, status })),
			{ ...base, publicar_portais: false },
			{ ...base, ativo: false },
		],
		config,
	);
	assert.equal(r.imoveis.length, 1);
	assert.equal(r.ignorados, 5);
	assert.ok(
		prepararImovel({ ...base, finalidade: "venda_aluguel_temporada" }).erros.some((e) =>
			e.includes("apenas um período"),
		),
	);
	const diaria = prepararFeed([{ ...base, finalidade: "temporada", valor_temporada: 300 }], config);
	assert.ok(diaria.xml);
	assert.ok(diaria.xml.includes('period="Daily">300'));
	assert.ok(!diaria.xml.includes("<ListPrice"));
});
test("arquivos locais, PNG, fotos duplicadas, tipo desconhecido e texto longo bloqueiam", () => {
	for (const url of [
		"/api/arquivos/a.jpg",
		"http://localhost/a.jpg",
		"http://127.0.0.1/a.jpg",
		"https://fotos.example.com/a.png",
		"https://login:senha@fotos.example.com/a.jpg",
	])
		assert.ok(
			prepararImovel({ ...base, fotos: [...base.fotos.slice(0, 4), { url }] }).erros.length,
			url,
		);
	for (const mudanca of [
		{ fotos: base.fotos.slice(0, 4) },
		{ fotos: [...base.fotos, { ...item(base.fotos) }] },
		{ tipo_imovel: "desconhecido" },
		{ descricao: "a".repeat(3000) },
		{ descricao: "Descrição <b>HTML</b>" },
		{ titulo: "Curto" },
		{ valor_venda: 0 },
		{ area_util: 0 },
	])
		assert.ok(prepararImovel({ ...base, ...mudanca }).erros.length, JSON.stringify(mudanca));
});
test("metadados privados não vazam, sem truncar descrição ou perder selecionadas antigas", () => {
	const r = prepararImovel({
		...base,
		caracteristicas: [
			{
				codigo: "area_servico_isolada",
				nome: "Área de serviço isolada",
				categoria: "imovel",
				ativo: false,
			},
			{ codigo: "nova_sem_mapa", nome: "Característica nova", categoria: "gerais" },
		],
	});
	assert.equal(r.mapeamento.length, 2);
	assert.ok(r.fragmento.includes("Característica nova"));
	assert.ok(r.fragmento.includes("Maid&apos;s Quarters"));
	assert.equal(prepararFeed([base, { ...base, id: "outra" }], config).xml, null);
});
test("YouTube canônico, sem inventar equivalência para links ou tipos inválidos", () => {
	const r = prepararFeed(
		[{ ...base, midias: [{ tipo: "video", url: "https://youtu.be/abcdefghijk" }] }],
		config,
	);
	assert.ok(r.xml);
	assert.ok(r.xml.includes('medium="video">https://www.youtube.com/watch?v=abcdefghijk'));
	assert.ok(
		prepararImovel({
			...base,
			midias: [{ tipo: "video", url: "https://youtube.com.evil.com/watch?v=abcdefghijk" }],
		}).erros.length,
	);
	assert.ok(
		prepararImovel({ ...base, tipo_imovel: "kitnet" }).erros.some((e) =>
			e.includes("zero dormitórios"),
		),
	);
});
export { base, config };

test("atributos públicos adicionais são preservados sem converter condições comerciais em filtros errados", () => {
	const r = prepararImovel({
		...base,
		dados_complementares: {
			alto_padrao: true,
			aceita_permuta: true,
			esquina: true,
			orientacao_solar: "norte",
			proximidades: ["Praia"],
			chave_nome: "SEGREDO",
		},
		situacao: "em_construcao",
	});
	for (const texto of [
		"Alto padrão",
		"Aceita permuta",
		"Corner Property",
		"Face norte",
		"Em construção",
		"Próximo a Praia",
	])
		assert.ok(r.fragmento.includes(texto), texto);
	assert.ok(!r.fragmento.includes("SEGREDO"));
	assert.ok(prepararImovel({ ...base, situacao: "lancamento" }).fragmento.includes("Lançamento"));
});

test("terreno exporta a área da coluna area_terreno", () => {
	const terreno = {
		...base,
		tipo_imovel: "terreno",
		finalidade: "venda",
		quartos: 0,
		banheiros: 0,
		suites: 0,
		vagas_garagem: 0,
		area_util: null,
		area_total: null,
	};
	const r = prepararImovel({ ...terreno, area_terreno: "360.75" });
	assert.ok(r.fragmento.includes('<LotArea unit="square metres">360</LotArea>'), r.fragmento);
	assert.ok(
		prepararImovel({ ...terreno, area_terreno: null }).erros.includes(
			"Informe a área do terreno em m².",
		),
	);
});

test("caracteres de controle proibidos no XML bloqueiam a exportação; quebras de linha não", () => {
	const erro = "Há caracteres de controle incompatíveis com XML. Revise os textos.";
	assert.ok(
		prepararImovel({ ...base, titulo: "Apartamento \u0001 de teste" }).erros.includes(erro),
	);
	assert.ok(
		!prepararImovel({
			...base,
			descricao: `${base.descricao}\n\tSegunda linha.\r\n`,
		}).erros.includes(erro),
	);
	assert.ok(
		prepararFeed([base], { ...config, nome: "Imobiliária\u0007" }).erros.includes(
			"Contato público contém caracteres inválidos.",
		),
	);
});
