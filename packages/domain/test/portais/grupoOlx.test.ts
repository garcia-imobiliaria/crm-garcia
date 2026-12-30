import assert from "node:assert/strict";

import { test } from "vitest";

import { item } from "@crm/testing";

import { prepararFeed, prepararImovel } from "../../src/portais/grupoOlx";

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
	fotos: Array.from({ length: 5 }, (_, numero) => ({
		url: `https://fotos.example.com/${numero}.jpg`,
		titulo: 'Sala "luz"',
	})),
	caracteristicas: [
		{ codigo: "piscina_condominio", nome: "Piscina", categoria: "condominio" },
		{ codigo: "sofa", nome: "Sofá", categoria: "imovel" },
	],
	dados_complementares: { uso: "residencial" as const, observacoes_internas: "SEGREDO" },
	proprietarios: [{ nome: "PROPRIETARIO_SECRETO" }],
};
test("VRSync mantém venda e aluguel, escapa XML e preserva todas as características", () => {
	const resultado = prepararFeed([base], config);
	assert.equal(resultado.exportavel, true);
	assert.ok(resultado.xml);
	assert.equal(item(resultado.imoveis).erros.length, 0);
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
		assert.ok(resultado.xml.includes(trecho), trecho);
	assert.ok(!resultado.xml.includes("SEGREDO"));
	assert.ok(!resultado.xml.includes("PROPRIETARIO_SECRETO"));
	assert.equal((resultado.xml.match(/primary="true"/g) ?? []).length, 1);
	assert.equal(item(item(resultado.imoveis).mapeamento, 1).destino, null);
	assert.ok(item(resultado.imoveis).avisos.length);
});
test("só o anúncio com problema fica de fora; sem nenhum pronto, não há arquivo", () => {
	const ruim = { ...base, id: "2", codigo_referencia: "IMV-RUIM", cep: "123" };
	const resultado = prepararFeed([base, ruim], config);
	assert.equal(resultado.exportavel, true);
	assert.ok(resultado.xml);
	assert.equal((resultado.xml.match(/<Listing>/g) ?? []).length, 1);
	assert.ok(resultado.xml.includes("IMV-123"));
	assert.ok(!resultado.xml.includes("IMV-RUIM"));
	assert.ok(item(resultado.imoveis, 1).erros.some((erro) => erro.includes("CEP")));

	const nenhum = prepararFeed([ruim], config);
	assert.equal(nenhum.exportavel, false);
	assert.equal(nenhum.xml, null);
	assert.ok(nenhum.erros.includes("Nenhum anúncio está pronto para o portal."));
	assert.equal(prepararFeed([base], {}).xml, null);
	assert.equal(prepararFeed([], config).xml, null);
});
test("dois imóveis com o mesmo código ficam de fora, e os outros seguem", () => {
	const outro = { ...base, id: "3", codigo_referencia: "IMV-OUTRO" };
	const resultado = prepararFeed([base, { ...base, id: "2" }, outro], config);
	assert.ok(resultado.xml);
	assert.equal((resultado.xml.match(/<Listing>/g) ?? []).length, 1);
	assert.ok(resultado.xml.includes("IMV-OUTRO"));
	for (const posicao of [0, 1])
		assert.ok(item(resultado.imoveis, posicao).erros.includes("Outro imóvel usa o mesmo código."));
});
test("a foto guardada no CRM sai com o endereço público em JPEG", () => {
	const ids = Array.from(
		{ length: 5 },
		(_, numero) => `0b7c1e2a-5d6f-4a8b-9c0d-1e2f3a4b5c6${numero}`,
	);
	const guardado = { ...base, fotos: ids.map((id) => ({ url: `/api/fotos/${id}` })) };
	const resultado = prepararFeed([guardado], { ...config, site: "https://garciaimoveis.com.br" });
	assert.deepEqual(item(resultado.imoveis).erros, []);
	assert.ok(resultado.xml);
	for (const id of ids)
		assert.ok(resultado.xml.includes(`>https://garciaimoveis.com.br/site/fotos/${id}.jpg</Item>`));
	assert.ok(!resultado.xml.includes("/api/fotos/"));
	assert.ok(!item(resultado.imoveis).avisos.some((aviso) => aviso.startsWith("Fotos")));
	assert.equal(prepararFeed([guardado], config).xml, null);
});
test("status e preferência respeitados; mensal e diária não se sobrepõem silenciosamente", () => {
	const resultado = prepararFeed(
		[
			base,
			...["vendido", "alugado", "inativo"].map((status) => ({ ...base, status })),
			{ ...base, publicar_portais: false },
			{ ...base, ativo: false },
		],
		config,
	);
	assert.equal(resultado.imoveis.length, 1);
	assert.equal(resultado.ignorados, 5);
	assert.ok(
		prepararImovel({ ...base, finalidade: "venda_aluguel_temporada" }).erros.some((erro) =>
			erro.includes("apenas um período"),
		),
	);
	const diaria = prepararFeed([{ ...base, finalidade: "temporada", valor_temporada: 300 }], config);
	assert.ok(diaria.xml);
	assert.ok(diaria.xml.includes('period="Daily">300'));
	assert.ok(!diaria.xml.includes("<ListPrice"));
});
test("arquivos locais, PNG, fotos duplicadas, tipo desconhecido e texto longo bloqueiam", () => {
	for (const url of [
		"/api/fotos/0b7c1e2a-5d6f-4a8b-9c0d-1e2f3a4b5c6d",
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
	const resultado = prepararImovel({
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
	assert.equal(resultado.mapeamento.length, 2);
	assert.ok(resultado.fragmento.includes("Característica nova"));
	assert.ok(resultado.fragmento.includes("Maid&apos;s Quarters"));
	assert.equal(prepararFeed([base, { ...base, id: "outra" }], config).xml, null);
});
test("YouTube canônico, sem inventar equivalência para links ou tipos inválidos", () => {
	const resultado = prepararFeed(
		[{ ...base, midias: [{ tipo: "video", url: "https://youtu.be/abcdefghijk" }] }],
		config,
	);
	assert.ok(resultado.xml);
	assert.ok(resultado.xml.includes('medium="video">https://www.youtube.com/watch?v=abcdefghijk'));
	assert.ok(
		prepararImovel({
			...base,
			midias: [{ tipo: "video", url: "https://youtube.com.evil.com/watch?v=abcdefghijk" }],
		}).erros.length,
	);
	assert.ok(
		prepararImovel({ ...base, tipo_imovel: "kitnet" }).erros.some((erro) =>
			erro.includes("zero dormitórios"),
		),
	);
});
export { base, config };

test("atributos públicos adicionais são preservados sem converter condições comerciais em filtros errados", () => {
	const resultado = prepararImovel({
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
		assert.ok(resultado.fragmento.includes(texto), texto);
	assert.ok(!resultado.fragmento.includes("SEGREDO"));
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
	const resultado = prepararImovel({ ...terreno, area_terreno: "360.75" });
	assert.ok(
		resultado.fragmento.includes('<LotArea unit="square metres">360</LotArea>'),
		resultado.fragmento,
	);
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
