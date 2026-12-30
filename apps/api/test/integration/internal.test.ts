// Casos que precisam do processo da API: spies, ambiente alterado em tempo de execução, o
// importador Imobzi, a vitrine `/publico/*` (fora do painel) e a repetição das migrações.
// Os demais testes de integração ficam em `test/stack`, só por HTTP no painel.
// As fatias T08–T14 levam cada caso daqui para testes do core.
import { randomBytes } from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

import express from "express";
import { afterAll, beforeAll, expect, test, vi } from "vitest";

import { criarBancoDescartavel, migrar, opcoesPool, PASTA_MIGRACOES } from "@crm/database";
import * as armazenamento from "@crm/domain/src/armazenamento/servico";
import email from "@crm/domain/src/comum/email";
import pool from "@crm/domain/src/comum/pool";
import { excluirVencidos } from "@crm/domain/src/contatos/retencaoDocumentosContatos";
import { configLogin } from "@crm/domain/src/usuarios/configLogin";
import { OPCOES_SENHA } from "@crm/domain/src/usuarios/senhas";
import {
	contactWriteResponse,
	createUserResponse,
	failureEnvelope,
	PERFIS,
	propertyCreatedResponse,
	propertyDetailResponse,
	propertyWriteResponse,
	showcaseDetailResponse,
	showcaseListResponse,
} from "@crm/shared";
import { checked, item, png, presente, rawItems, readResponse } from "@crm/testing";

import { gravarImovel } from "../../scripts/imobzi/importar-imoveis";
import app from "../../src/app";
import * as imovelController from "../../src/controllers/imovelController";

import type { Server } from "node:http";

import type { BancoDescartavel } from "@crm/database";
import type { Perfil } from "@crm/shared";
import type { StackResponse } from "@crm/testing";

// Todas as escritas são restritas a um banco e a uma pasta criados exclusivamente por este arquivo.
const pastaFotosTeste = fs.mkdtempSync(path.join(os.tmpdir(), "crm-fotos-teste-"));
process.env.UPLOAD_DIR = pastaFotosTeste;
let banco: BancoDescartavel | undefined;
process.env.JWT_SECRET = randomBytes(48).toString("hex");
process.env.LOGIN_TERMOS_URL = "https://teste.example/termos";
process.env.LOGIN_PRIVACIDADE_URL = "https://teste.example/privacidade";
process.env.LOGIN_LEGAL_REVISAO = "teste-1";

const aceiteLogin = () => ({ aceite_legal: true, versao_legal: configLogin().versao });
const senha = "Senha-de-teste-123";
const imovelBase = {
	logradouro: "Rua de Teste",
	bairro: "Centro",
	cidade: "João Pessoa",
	estado: "PB",
	cep: "58010000",
	titulo: "Casa de teste",
	tipo_imovel: "casa",
	finalidade: "venda",
	valor_venda: 250000,
};
let server: Server | undefined;
let base = "";
const usuarios = new Map<Perfil, string>();
const tokens = new Map<Perfil, string>();

/**
 * Token JWT devolvido no corpo do login da API (o painel o guarda só no cookie).
 *
 * @param json - Corpo do login.
 *
 * @returns O token.
 */
function tokenDe(json: unknown): string {
	if (
		typeof json === "object" &&
		json !== null &&
		"token" in json &&
		typeof json.token === "string"
	)
		return json.token;
	throw new Error("Login sem token.");
}

/**
 * Chama a API em processo, autenticada como um perfil.
 *
 * @param caminho - Caminho abaixo de `/api`.
 * @param perfil - Perfil da conta semeada, ou null para anônimo.
 * @param method - Método HTTP.
 * @param body - Corpo JSON.
 *
 * @returns A resposta lida.
 */
async function request(
	caminho: string,
	perfil: Perfil | null = null,
	method = "GET",
	body?: unknown,
): Promise<StackResponse> {
	const token = perfil === null ? undefined : presente(tokens.get(perfil), `token de ${perfil}`);
	return readResponse(
		await fetch(`${base}/api${caminho}`, {
			method,
			headers: {
				"Content-Type": "application/json",
				...(token === undefined ? {} : { Authorization: `Bearer ${token}` }),
			},
			...(body === undefined ? {} : { body: JSON.stringify(body) }),
		}),
	);
}

/**
 * Lê uma rota pública da API (fora de `/api`), sem autenticação.
 *
 * @param caminho - Caminho a partir da raiz, por exemplo `/publico/imoveis`.
 *
 * @returns A resposta lida.
 */
async function publico(caminho: string): Promise<StackResponse> {
	return readResponse(await fetch(`${base}${caminho}`));
}

/**
 * Cadastra um imóvel a partir de `imovelBase`.
 *
 * @param perfil - Perfil que cadastra.
 * @param extra - Campos que substituem os da base.
 *
 * @returns O imóvel criado.
 */
async function criar(perfil: Perfil = "corretor", extra: Record<string, unknown> = {}) {
	const resposta = await request("/imoveis", perfil, "POST", { ...imovelBase, ...extra });
	return checked(resposta, 201, propertyCreatedResponse).dados;
}

/**
 * Conta linhas com uma consulta `count(*)::int AS n`.
 *
 * @param sql - Consulta.
 * @param valores - Parâmetros.
 *
 * @returns O número de linhas.
 */
async function contar(sql: string, valores: unknown[] = []): Promise<number | undefined> {
	return (await pool.query<{ n: number }>(sql, valores)).rows[0]?.n;
}

beforeAll(async () => {
	banco = await criarBancoDescartavel(process.env);
	// O pool da API ainda não abriu conexões: passa a apontar para o banco descartável.
	Object.assign(pool.options, opcoesPool(process.env, banco.nome));
	const atual = await pool.query<{ banco: string }>("SELECT current_database() AS banco");
	expect(atual.rows[0]?.banco).toBe(banco.nome);
	await migrar(pool);
	const hash = await Bun.password.hash(senha, OPCOES_SENHA);
	for (const perfil of PERFIS) {
		const { rows } = await pool.query<{ id: string }>(
			"INSERT INTO usuarios (nome, email, senha_hash, perfil) VALUES ($1, $2, $3, $4) RETURNING id",
			[perfil, `${perfil}@example.com`, hash, perfil],
		);
		usuarios.set(perfil, presente(rows[0], `usuário ${perfil}`).id);
	}
	const ouvindo = app.listen(0, "127.0.0.1");
	server = ouvindo;
	await new Promise((resolve) => ouvindo.once("listening", resolve));
	const endereco = ouvindo.address();
	if (endereco === null || typeof endereco === "string") throw new Error("API sem porta TCP.");
	base = `http://127.0.0.1:${String(endereco.port)}`;
	for (const perfil of PERFIS) {
		const resposta = await request("/login", null, "POST", {
			email: ` ${perfil.toUpperCase()}@EXAMPLE.COM `,
			senha,
			...aceiteLogin(),
		});
		expect(resposta.status).toBe(200);
		tokens.set(perfil, tokenDe(resposta.json));
	}
});

afterAll(async () => {
	vi.restoreAllMocks();
	const ativo = server;
	if (ativo) await new Promise((resolve) => ativo.close(resolve));
	await pool.end();
	await banco?.apagar();
	if (
		path.dirname(pastaFotosTeste) !== path.resolve(os.tmpdir()) ||
		!path.basename(pastaFotosTeste).startsWith("crm-fotos-teste-")
	)
		throw new Error("Pasta de teste inválida");
	fs.rmSync(pastaFotosTeste, { recursive: true, force: true });
});

test("vitrine pública: publicação, filtros, preços ocultos e dados privados", async () => {
	const imovel = await criar("gerente", {
		titulo: "Vitrine exclusiva QA",
		publicado_site: true,
		mostrar_valor_site: true,
		latitude: -7.1,
		longitude: -34.8,
		dados_complementares: { observacoes_internas: "SEGREDO", exibir_valor_venda: false },
	});
	const privado = await criar("gerente", { titulo: "Vitrine exclusiva QA", publicado_site: false });
	const resposta = await publico("/publico/imoveis?busca=Vitrine%20exclusiva%20QA");
	const lista = checked(resposta, 200, showcaseListResponse);
	expect(lista.total).toBe(1);
	const vitrine = item(lista.dados);
	expect(vitrine.id).toBe(imovel.id);
	expect(vitrine.valor_venda).toBeNull();
	// Corpo bruto: a análise pelo contrato descartaria campos vazados.
	const bruto = item(rawItems(resposta));
	for (const caso of [
		"dados_complementares",
		"logradouro",
		"numero",
		"latitude",
		"longitude",
		"criado_por",
	])
		expect(bruto).not.toHaveProperty(caso);
	const regiao = presente(vitrine.regiao ?? undefined, "região");
	expect(lista.regioes.length).toBeGreaterThan(0);
	// Nem os imóveis nem os grupos de regiões trazem coordenadas exatas.
	expect(resposta.text).not.toMatch(/"(latitude|longitude)"/);
	const regional = checked(
		await publico(
			`/publico/imoveis?regiao=${encodeURIComponent(regiao.codigo)}&busca=Vitrine%20exclusiva%20QA`,
		),
		200,
		showcaseListResponse,
	);
	expect(regional.total).toBe(1);
	const porCidade = checked(
		await publico("/publico/imoveis?busca=Joao%20Pessoa&tipo=casa"),
		200,
		showcaseListResponse,
	);
	expect(porCidade.dados.map((item) => item.id)).toContain(imovel.id);
	expect((await publico(`/publico/imoveis/${privado.id}`)).status).toBe(404);
	expect((await publico("/publico/imoveis?page=-1")).status).toBe(400);
	expect((await publico("/publico/imoveis?finalidade=invalido")).status).toBe(400);
	const acimaDoMaximo = checked(
		await publico("/publico/imoveis?busca=Vitrine%20exclusiva%20QA&finalidade=venda&max=999999"),
		200,
		showcaseListResponse,
	);
	expect(acimaDoMaximo.total).toBe(0);
	expect((await publico("/publico/fotos/00000000-0000-0000-0000-000000000000")).status).toBe(404);
	const imagem = png();
	const envio = await fetch(`${base}/api/imoveis/${imovel.id}/fotos`, {
		method: "POST",
		headers: {
			"Content-Type": "image/png",
			"Authorization": `Bearer ${presente(tokens.get("gerente"), "token do gerente")}`,
		},
		body: Buffer.from(imagem),
	});
	expect(envio.status).toBe(201);
	const ficha = checked(
		await publico(`/publico/imoveis/${imovel.id}`),
		200,
		showcaseDetailResponse,
	);
	const fotoPublica = item(ficha.dados.fotos).url;
	expect(fotoPublica).toMatch(/^\/site\/fotos\/[0-9a-f-]{36}$/);
	const caminhoFoto = fotoPublica.replace("/site/fotos/", "/publico/fotos/");
	const servida = await fetch(`${base}${caminhoFoto}`);
	expect(servida.status).toBe(200);
	expect(servida.headers.get("cache-control")).toBe("no-store");
	expect(new Uint8Array(await servida.arrayBuffer())).toEqual(imagem);
	// Quem já tem a foto só confirma que ela continua pública, sem baixar de novo.
	const etiqueta = presente(servida.headers.get("etag") ?? undefined, "etag");
	const confirmar = () =>
		fetch(`${base}${caminhoFoto}`, { headers: { "If-None-Match": etiqueta } });
	const confirmada = await confirmar();
	expect(confirmada.status).toBe(304);
	expect((await confirmada.arrayBuffer()).byteLength).toBe(0);
	checked(
		await request(`/imoveis/${imovel.id}`, "gerente", "PUT", { publicado_site: false }),
		200,
		propertyWriteResponse,
	);
	expect((await publico(`/publico/imoveis/${imovel.id}`)).status).toBe(404);
	expect((await publico(caminhoFoto)).status).toBe(404);
	expect((await confirmar()).status).toBe(404);
});

test("vitrine pública: filtros inválidos respondem com o envelope de erro", async () => {
	for (const consulta of [
		"page=-1",
		"finalidade=invalido",
		"quartos=12",
		"max=100",
		"regiao=norte",
		`busca=${"x".repeat(151)}`,
	]) {
		const resposta = await publico(`/publico/imoveis?${consulta}`);
		expect(checked(resposta, 400, failureEnvelope).mensagem, consulta).not.toBe("");
	}
});

test("retenção: documento de contato sem vínculo por 45 dias é excluído, com histórico", async () => {
	const contato = checked(
		await request("/contatos", "gerente", "POST", { nome: "Contato retenção QA" }),
		201,
		contactWriteResponse,
	).dados;
	const autor = presente(usuarios.get("gerente"), "gerente");
	const objetos = new Map<string, string>();
	const anexar = async () => {
		const objetoId = await armazenamento.guardar(
			new TextEncoder().encode("%PDF-1.4\n%%EOF"),
			"application/pdf",
		);
		const id = presente(
			(
				await pool.query<{ id: string }>(
					"INSERT INTO contato_documentos(contato_id,nome,tipo,mime,objeto_id,criado_por) VALUES($1,'Renda.pdf','renda','application/pdf',$2,$3) RETURNING id",
					[contato.id, objetoId, autor],
				)
			).rows[0],
			"documento",
		).id;
		objetos.set(id, objetoId);
		return id;
	};
	const arquivoDoDocumento = (id: string) =>
		path.join(pastaFotosTeste, "local", presente(objetos.get(id), "objeto"));
	const inicioDoPrazo = async (id: string) =>
		(
			await pool.query<{ sem_vinculo_desde: Date | null }>(
				"SELECT sem_vinculo_desde FROM contato_documentos WHERE id=$1",
				[id],
			)
		).rows[0]?.sem_vinculo_desde;
	const recente = async (id: string) =>
		Date.now() - presente((await inicioDoPrazo(id)) ?? undefined, "prazo").getTime() < 10_000;
	const envelhecer = (id: string, dias: number) =>
		pool.query(
			"UPDATE contato_documentos SET sem_vinculo_desde=now()-make_interval(days=>$2) WHERE id=$1",
			[id, dias],
		);
	const existe = async (id: string) =>
		await contar("SELECT count(*)::int AS n FROM contato_documentos WHERE id=$1", [id]);

	// Sem vínculo, o prazo começa no envio e só vence depois de 45 dias.
	const documento = await anexar();
	expect(await recente(documento)).toBe(true);
	await envelhecer(documento, 44);
	expect(await excluirVencidos()).toBe(0);

	// Um vínculo atual suspende a contagem, mesmo com um prazo antigo gravado.
	const imovel = await criar("gerente");
	await pool.query(
		"INSERT INTO contato_imoveis(contato_id,imovel_id,papel) VALUES($1,$2,'inquilino')",
		[contato.id, imovel.id],
	);
	expect(await inicioDoPrazo(documento)).toBeNull();
	await envelhecer(documento, 46);
	expect(await excluirVencidos()).toBe(0);
	await pool.query("UPDATE contato_documentos SET sem_vinculo_desde=NULL WHERE id=$1", [documento]);

	// Remover o último vínculo inicia um novo prazo.
	await pool.query("DELETE FROM contato_imoveis WHERE contato_id=$1", [contato.id]);
	expect(await recente(documento)).toBe(true);

	// Proprietário e captador também são vínculos.
	await pool.query(
		"INSERT INTO imovel_proprietarios(imovel_id,contato_id,percentual) VALUES($1,$2,100)",
		[imovel.id, contato.id],
	);
	expect(await inicioDoPrazo(documento)).toBeNull();
	await pool.query("DELETE FROM imovel_proprietarios WHERE contato_id=$1", [contato.id]);
	expect(await recente(documento)).toBe(true);
	await pool.query(
		"UPDATE imoveis SET dados_complementares=jsonb_build_object('captador_contato_id',$2::text) WHERE id=$1",
		[imovel.id, contato.id],
	);
	expect(await inicioDoPrazo(documento)).toBeNull();
	await pool.query("UPDATE imoveis SET dados_complementares='{}' WHERE id=$1", [imovel.id]);

	// Vencido: duas execuções simultâneas excluem uma única vez e registram no histórico.
	const vencido = await anexar();
	await envelhecer(vencido, 46);
	const excluidos = await Promise.all([excluirVencidos(), excluirVencidos()]);
	expect(excluidos.reduce((soma, parcela) => soma + parcela, 0)).toBe(1);
	expect(await existe(vencido)).toBe(0);
	expect(await existe(documento)).toBe(1);
	// O arquivo do documento vencido sai do armazenamento; o do outro fica.
	expect(
		await contar("SELECT count(*)::int AS n FROM objetos WHERE id=$1", [
			presente(objetos.get(vencido), "objeto"),
		]),
	).toBe(0);
	expect(fs.existsSync(arquivoDoDocumento(vencido))).toBe(false);
	expect(fs.existsSync(arquivoDoDocumento(documento))).toBe(true);
	const historico = (
		await pool.query<{ texto: string | null }>(
			"SELECT texto FROM contato_historico WHERE contato_id=$1",
			[contato.id],
		)
	).rows.map((linha) => linha.texto);
	expect(historico).toContain(
		`Documento excluído automaticamente após 45 dias sem vínculo: ${vencido}`,
	);
});

/** Migrações geradas, pelo diário do `drizzle-kit`: o banco de teste deve ter todas aplicadas. */
const MIGRACOES = (
	JSON.parse(fs.readFileSync(path.join(PASTA_MIGRACOES, "meta", "_journal.json"), "utf8")) as {
		entries: unknown[];
	}
).entries.length;

test("migração repetível e índice de e-mail sem distinção de caixa", async () => {
	expect(await contar("SELECT count(*)::int AS n FROM drizzle.__drizzle_migrations")).toBe(
		MIGRACOES,
	);
	await expect(
		pool.query(
			"INSERT INTO usuarios (nome,email,senha_hash) VALUES ('Duplicado','CORRETOR@example.com','hash')",
		),
	).rejects.toMatchObject({ code: "23505" });
});

test("migração recusa um banco das migrações SQL anteriores sem aplicar nada", async () => {
	await pool.query("CREATE TABLE schema_migrations (arquivo TEXT PRIMARY KEY)");
	try {
		await expect(migrar(pool)).rejects.toThrow("migrações SQL anteriores");
		expect(await contar("SELECT count(*)::int AS n FROM drizzle.__drizzle_migrations")).toBe(
			MIGRACOES,
		);
	} finally {
		await pool.query("DROP TABLE schema_migrations");
	}
});

test("login sem checkbox autentica e não fabrica aceite jurídico (sem termos configurados)", async () => {
	const corretor = presente(usuarios.get("corretor"), "corretor");
	const url = process.env.LOGIN_TERMOS_URL;
	try {
		delete process.env.LOGIN_TERMOS_URL;
		const resposta = await request("/login", null, "POST", {
			email: "corretor@example.com",
			senha,
			...aceiteLogin(),
		});
		expect(resposta.status).toBe(200);
		expect(
			await contar("SELECT count(*)::int AS n FROM usuario_aceites WHERE usuario_id = $1", [
				corretor,
			]),
		).toBe(0);
	} finally {
		process.env.LOGIN_TERMOS_URL = url;
	}
});

test("recuperação por e-mail: serviço indisponível e falha de envio", async () => {
	const gerente = presente(usuarios.get("gerente"), "gerente");
	const config = vi.spyOn(email, "configurado").mockImplementation(() => false);
	const envio = vi.spyOn(email, "enviarRecuperacao").mockResolvedValue(undefined);
	const pendentes = () =>
		contar("SELECT count(*)::int AS n FROM usuario_recuperacoes WHERE usuario_id = $1", [gerente]);
	try {
		const pedido = () => request("/esqueci-senha", null, "POST", { email: "gerente@example.com" });
		expect((await pedido()).status).toBe(503);
		config.mockImplementation(() => true);
		expect((await pedido()).status).toBe(200);
		expect(await pendentes()).toBe(1);
		envio.mockImplementation(async () => {
			throw new Error("Falha SMTP simulada");
		});
		expect((await pedido()).status).toBe(200);
		expect(await pendentes()).toBe(0);
	} finally {
		config.mockRestore();
		envio.mockRestore();
	}
});

test("convite: sem e-mail configurado nada é criado; com falha de envio dá para reenviar", async () => {
	const config = vi.spyOn(email, "configurado").mockImplementation(() => false);
	const envio = vi
		.spyOn(email, "enviarConvite")
		.mockRejectedValue(new Error("Falha SMTP simulada"));
	const convidado = {
		nome: "Pessoa Convidada",
		email: "convidada@example.com",
		perfil: "corretor",
	};
	const convidar = () => request("/usuarios", "administrador", "POST", convidado);
	const links = () =>
		contar(
			"SELECT count(*)::int AS n FROM usuario_recuperacoes r JOIN usuarios u ON u.id = r.usuario_id WHERE u.email = $1",
			[convidado.email],
		);
	const contas = () =>
		contar("SELECT count(*)::int AS n FROM usuarios WHERE email = $1", [convidado.email]);
	try {
		expect((await convidar()).status).toBe(503);
		expect(await contas()).toBe(0);

		config.mockImplementation(() => true);
		const criado = await convidar();
		expect(criado.status).toBe(201);
		const { dados } = createUserResponse.parse(criado.json);
		expect(dados.convite_enviado).toBe(false);
		expect(await links()).toBe(0);

		const reenviar = () => request(`/usuarios/${dados.id}/convite`, "administrador", "POST", {});
		expect((await reenviar()).status).toBe(502);
		expect(await links()).toBe(0);
		envio.mockResolvedValue(undefined);
		expect((await reenviar()).status).toBe(200);
		expect(await links()).toBe(1);
	} finally {
		config.mockRestore();
		envio.mockRestore();
		await pool.query("DELETE FROM usuarios WHERE email = $1", [convidado.email]);
	}
});

test("rollback de cadastro com fotos e tratamento de falha de conexão", async () => {
	await pool.query(
		"ALTER TABLE imovel_fotos ADD CONSTRAINT teste_foto CHECK (url <> 'https://example.com/falha.jpg')",
	);
	const antes = await contar("SELECT count(*)::int AS n FROM imoveis");
	const falha = await request("/imoveis", "corretor", "POST", {
		...imovelBase,
		fotos: ["https://example.com/ok.jpg", "https://example.com/falha.jpg"],
	});
	expect(falha.status).toBe(500);
	expect(await contar("SELECT count(*)::int AS n FROM imoveis")).toBe(antes);

	// O controller roda numa app mínima que já entrega o usuário autenticado: a autenticação
	// real também usa o pool, e a falha simulada precisa acontecer depois dela.
	let erro: unknown;
	const usuario = {
		id: presente(usuarios.get("corretor"), "corretor"),
		nome: "corretor",
		email: "corretor@example.com",
		perfil: "corretor",
	} as const;
	const mini = express();
	mini.use(express.json());
	mini.post("/", (req, res) => {
		req.usuario = usuario;
		void imovelController.criarImovel(req, res, (recebido: unknown) => {
			erro = recebido;
			res.status(500).end();
		});
	});
	const ouvindo = mini.listen(0, "127.0.0.1");
	await new Promise((resolve) => ouvindo.once("listening", resolve));
	const conectado = vi
		.spyOn(pool, "connect")
		.mockImplementation(() => Promise.reject(new Error("Conexão de teste indisponível")));
	try {
		const endereco = ouvindo.address();
		if (endereco === null || typeof endereco === "string") throw new Error("App sem porta TCP.");
		const resposta = await fetch(`http://127.0.0.1:${String(endereco.port)}/`, {
			method: "POST",
			headers: { "Content-Type": "application/json" },
			body: JSON.stringify(imovelBase),
		});
		expect(resposta.status).toBe(500);
		expect(erro).toEqual(new Error("Conexão de teste indisponível"));
	} finally {
		conectado.mockRestore();
		await new Promise((resolve) => ouvindo.close(resolve));
	}
});

test("importação preserva galeria omitida e não perde fotos ao falhar", async () => {
	const client = await pool.connect();
	const dados = { ...imovelBase, imobzi_id: "teste-importacao", codigo_referencia: "IMPORT-TESTE" };
	// `gravarImovel` tipa o id como número, mas devolve o UUID da linha.
	const fotosDe = (id: unknown) =>
		client.query<{ url: string }>("SELECT url FROM imovel_fotos WHERE imovel_id = $1", [id]);
	try {
		await client.query("BEGIN");
		const id = await gravarImovel(client, dados, {
			photos: { photos: [{ db_id: "1", url: "https://example.com/original.jpg" }] },
		});
		await client.query("COMMIT");
		await client.query("BEGIN");
		await gravarImovel(client, dados, {});
		await client.query("COMMIT");
		expect((await fotosDe(id)).rows).toHaveLength(1);
		await client.query("BEGIN");
		await expect(
			gravarImovel(client, dados, {
				photos: { photos: [{ url: "https://example.com/falha.jpg" }] },
			}),
		).rejects.toThrow();
		await client.query("ROLLBACK");
		expect(item((await fotosDe(id)).rows).url).toBe("https://example.com/original.jpg");
	} finally {
		client.release();
	}
});

test("importação sem mapeamento de temporada não sobrescreve cadastro nem galeria", async () => {
	const criado = await criar("gerente", {
		finalidade: "venda_temporada",
		valor_temporada: 200,
		fotos: ["https://example.com/preservada.jpg"],
	});
	await pool.query("UPDATE imoveis SET imobzi_id = $1 WHERE id = $2", [
		"teste-temporada",
		criado.id,
	]);
	const client = await pool.connect();
	try {
		await client.query("BEGIN");
		await expect(
			gravarImovel(
				client,
				{
					...imovelBase,
					codigo_referencia: "TEMP-IMPORT",
					imobzi_id: "teste-temporada",
					titulo: "Não sobrescrever",
				},
				{ photos: { photos: [] } },
			),
		).rejects.toThrow(/temporada/);
		await client.query("ROLLBACK");
		const salvo = checked(
			await request(`/imoveis/${criado.id}`, "gerente"),
			200,
			propertyDetailResponse,
		).dados;
		expect(salvo.finalidade).toBe("venda_temporada");
		expect(Number(salvo.valor_temporada)).toBe(200);
		expect(salvo.titulo).toBe(criado.titulo);
		expect(salvo.fotos).toHaveLength(1);
	} finally {
		client.release();
	}
});

test("feed externo permanece desativado ou protegido e não libera XML parcial", async () => {
	const anterior = process.env.OLX_FEED_TOKEN;
	try {
		delete process.env.OLX_FEED_TOKEN;
		expect((await publico("/integracoes/grupo-olx.xml")).status).toBe(404);
		const token = "a".repeat(48);
		process.env.OLX_FEED_TOKEN = token;
		expect((await publico("/integracoes/grupo-olx.xml?token=errado")).status).toBe(404);
		const resposta = await publico(`/integracoes/grupo-olx.xml?token=${token}`);
		expect(resposta.status).toBe(503);
		expect(resposta.text).not.toContain("ListingDataFeed");
	} finally {
		if (anterior === undefined) delete process.env.OLX_FEED_TOKEN;
		else process.env.OLX_FEED_TOKEN = anterior;
	}
});

test("verificação do armazenamento: 200 quando grava, lê e apaga; 503 quando o driver falha", async () => {
	const certa = await publico("/health/armazenamento");
	expect(certa.status).toBe(200);
	expect(JSON.parse(certa.text)).toMatchObject({
		sucesso: true,
		bytes: 1024 * 1024,
	});
	const ocupado = path.join(pastaFotosTeste, "ocupado");
	fs.writeFileSync(ocupado, "");
	process.env.UPLOAD_DIR = ocupado;
	try {
		const quebrada = await publico("/health/armazenamento");
		expect(quebrada.status).toBe(503);
		expect(Object.keys(JSON.parse(quebrada.text) as object).sort()).toEqual([
			"mensagem",
			"sucesso",
		]);
	} finally {
		process.env.UPLOAD_DIR = pastaFotosTeste;
	}
});
