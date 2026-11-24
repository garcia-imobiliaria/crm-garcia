// PROVA (F-02a, passo 1): não mesclar. Confere no runtime da Vercel o que a F-02 precisa.
import { Readable } from "node:stream";
import { crc32, deflateSync } from "node:zlib";

import { S3Client } from "bun";

import type { Request, Response } from "express";

function bloco(tipo: string, dados: Buffer): Buffer {
	const corpo = Buffer.concat([Buffer.from(tipo, "ascii"), dados]);
	const saida = Buffer.alloc(corpo.length + 8);
	saida.writeUInt32BE(dados.length, 0);
	corpo.copy(saida, 4);
	saida.writeUInt32BE(crc32(corpo) >>> 0, corpo.length + 4);
	return saida;
}

function pngGrande(largura: number, altura: number): Buffer {
	const linhas = Buffer.alloc((largura * 3 + 1) * altura);
	for (let linha = 0; linha < altura; linha++)
		for (let coluna = 0; coluna < largura * 3; coluna++)
			linhas[linha * (largura * 3 + 1) + 1 + coluna] =
				(coluna * 7 + linha * 3 + ((coluna * linha) >> 6)) & 255;
	const cabecalho = Buffer.alloc(13);
	cabecalho.writeUInt32BE(largura, 0);
	cabecalho.writeUInt32BE(altura, 4);
	cabecalho.set([8, 2, 0, 0, 0], 8);
	return Buffer.concat([
		Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
		bloco("IHDR", cabecalho),
		bloco("IDAT", deflateSync(linhas, { level: 1 })),
		bloco("IEND", Buffer.alloc(0)),
	]);
}

async function provaS3() {
	const objetos = new Map<string, ArrayBuffer>();
	const servidor = Bun.serve({
		port: 0,
		hostname: "127.0.0.1",
		async fetch(req) {
			const chave = new URL(req.url).pathname;
			if (req.method === "PUT") {
				objetos.set(chave, await req.arrayBuffer());
				return new Response(null, { headers: { ETag: '"1"' } });
			}
			if (req.method === "DELETE") {
				objetos.delete(chave);
				return new Response(null, { status: 204 });
			}
			const objeto = objetos.get(chave);
			if (!objeto) return new Response(null, { status: 404 });
			return new Response(objeto, { headers: { ETag: '"1"' } });
		},
	});
	try {
		const cliente = new S3Client({
			endpoint: `http://127.0.0.1:${String(servidor.port)}`,
			accessKeyId: "a",
			secretAccessKey: "b",
			bucket: "prova",
			region: "auto",
		});
		const dados = Buffer.alloc(10 * 1024 * 1024, 7);
		await cliente.write("staging/x", dados);
		let lidos = 0;
		const leitor = cliente.file("staging/x").stream().getReader();
		for (let parte = await leitor.read(); !parte.done; parte = await leitor.read())
			lidos += parte.value.byteLength;
		await cliente.delete("staging/x");
		return { lidos, depois: await cliente.exists("staging/x") };
	} finally {
		void servidor.stop(true);
	}
}

const clienteFalso = (endpoint: string) =>
	new S3Client({ endpoint, accessKeyId: "AKIAPROVAPROVAPROVA0", secretAccessKey: "b", bucket: "prova-f02", region: "us-east-1" });

async function provaServidor() {
	const servidor = Bun.serve({ port: 0, hostname: "127.0.0.1", fetch: () => new Response("oi") });
	try {
		const url = `http://127.0.0.1:${String(servidor.port)}`;
		return { url: url.length > 0, texto: await (await fetch(url)).text() };
	} finally {
		void servidor.stop(true);
	}
}

async function provaS3Pequeno() {
	const servidor = Bun.serve({
		port: 0,
		hostname: "127.0.0.1",
		async fetch(req) {
			await req.arrayBuffer();
			return new Response(null, { headers: { ETag: '"1"' } });
		},
	});
	try {
		return await clienteFalso(`http://127.0.0.1:${String(servidor.port)}`).write("a", "pequeno");
	} finally {
		void servidor.stop(true);
	}
}

async function tentar(acao: () => unknown) {
	const inicio = performance.now();
	try {
		return { ok: true, valor: await acao(), ms: Math.round(performance.now() - inicio) };
	} catch (erro) {
		const detalhe = erro as { code?: string; cause?: unknown; name?: string; path?: string };
		return {
			ok: false,
			erro: String(erro).slice(0, 300),
			codigo: detalhe.code,
			causa: detalhe.cause === undefined ? undefined : String(detalhe.cause).slice(0, 200),
			ms: Math.round(performance.now() - inicio),
		};
	}
}

export async function prova(req: Request, res: Response) {
	res.json({
		bun: typeof Bun === "undefined" ? null : Bun.version,
		node_env: process.env.NODE_ENV ?? null,
		vercel: process.env.VERCEL ?? null,
		plataforma: `${process.platform}/${process.arch}`,
		imagem: await tentar(async () => {
			const original = pngGrande(4000, 3000);
			const saida = await new Bun.Image(original)
				.resize(2560, 2560, { fit: "inside" })
				.jpeg({ quality: 82 })
				.bytes();
			return { original: original.length, jpeg: saida.length, soi: saida[0] === 0xff };
		}),
		proxy: Object.keys(process.env).filter((nome) => /proxy/i.test(nome)),
		servidor: await tentar(provaServidor),
		presign: await tentar(() => clienteFalso("https://s3.us-east-1.amazonaws.com").presign("a").length),
		s3_rede_leitura: await tentar(() => clienteFalso("https://s3.us-east-1.amazonaws.com").file("a").text()),
		s3_rede_escrita: await tentar(() => clienteFalso("https://s3.us-east-1.amazonaws.com").write("a", "x")),
		s3_local_pequeno: await tentar(provaS3Pequeno),
		s3: await tentar(provaS3),
		memoria_mb: Math.round(process.memoryUsage().rss / 1048576),
	});
}

export function grande(req: Request, res: Response) {
	const total = 10 * 1024 * 1024;
	res.type("application/octet-stream");
	if (req.query.modo === "buffer") {
		res.send(Buffer.alloc(total, 1));
		return;
	}
	Readable.from(
		(function* () {
			for (let enviados = 0; enviados < total; enviados += 65536) yield Buffer.alloc(65536, 1);
		})(),
	).pipe(res);
}
