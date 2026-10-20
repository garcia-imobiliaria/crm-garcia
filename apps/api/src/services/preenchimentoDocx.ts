import { ajustarCabecalhos } from "./layoutDocx";
// Preenche os modelos Word originais preservando estilos, cabeçalho, rodapé e o bloco de
// assinaturas. Cada parágrafo substituído mantém a formatação do trecho que muda; valores, datas,
// nomes e papéis ficam em negrito; o modelo base pinta os campos [ASSIM] de vermelho.
import { readFile } from "node:fs/promises";
import { DOMParser, XMLSerializer } from "@xmldom/xmldom";
import JSZip from "jszip";
import type { Assinante } from "./participantesContrato";
import { arquivoModelo, type ArquivoModelo } from "./modelosContrato";

const W = "http://schemas.openxmlformats.org/wordprocessingml/2006/main";
const XML = "http://www.w3.org/XML/1998/namespace";

/** O que um gerador de contrato entrega para preencher o modelo Word. */
export interface ConteudoDocumento {
	/** Texto novo por posição de parágrafo no corpo (`w:body/w:p`); vazio remove o parágrafo. */
	substituicoes: Record<number, string>;
	titulo: string;

	/** Cidade e data da assinatura, no parágrafo `dataIndice`. */
	local: string;

	/** Linhas de assinatura, com um ou dois assinantes cada. */
	pares: Assinante[][];

	/** Nomes das partes, em negrito na qualificação quando não há administradora. */
	nomes: string[];

	/** Endereço do imóvel, sublinhado no parágrafo do imóvel. */
	enderecoImovel: string;

	/** Parágrafo da cidade e data; os seguintes do modelo (assinaturas antigas) são removidos. */
	dataIndice: number;

	/** Venda: sem o bloco de assinatura da administradora. */
	semAdministradora: boolean;

	/** Encargos e condições adicionais, antes da data. */
	adicionais: string;

	/** Modelo para download: campos entre colchetes em vermelho e metadados de autoria limpos. */
	modeloBase: boolean;
}

/** Trecho de um parágrafo que recebe um destaque. */
interface Trecho {
	inicio: number;
	fim: number;
	tipo: "negrito" | "campo" | "rotulo" | "endereco";
}

/**
 * Nó é um elemento.
 *
 * @param n - Nó do documento.
 *
 * @returns Verdadeiro para elementos.
 */
function elemento(n: Node | null | undefined): n is Element {
	return n?.nodeType === 1;
}

/**
 * Filhos diretos com o nome no espaço do Word.
 *
 * @param e - Elemento pai.
 * @param nome - Nome local (`p`, `r`, `t`...).
 *
 * @returns Os filhos, na ordem do documento.
 */
function filhos(e: Element, nome: string): Element[] {
	return Array.from(e.childNodes).filter(
		(n): n is Element => elemento(n) && n.namespaceURI === W && n.localName === nome,
	);
}

/**
 * Descendentes com o nome no espaço do Word.
 *
 * @param e - Elemento raiz da busca.
 * @param nome - Nome local.
 *
 * @returns Os descendentes, na ordem do documento.
 */
function todos(e: Element, nome: string): Element[] {
	return Array.from(e.getElementsByTagNameNS(W, nome));
}

/**
 * Texto visível de um parágrafo: a soma dos `w:t`.
 *
 * @param p - Parágrafo.
 *
 * @returns O texto.
 */
function textoDe(p: Element): string {
	return todos(p, "t")
		.map((t) => t.textContent ?? "")
		.join("");
}

/**
 * Cópia de um elemento.
 *
 * @param e - Elemento.
 * @param profundo - Copia também os filhos.
 *
 * @returns A cópia.
 */
function clonar(e: Element, profundo = true): Element {
	const c = e.cloneNode(profundo);
	if (!elemento(c)) throw new Error("Cópia inesperada no modelo Word.");
	return c;
}

/**
 * Remove o nó do pai, se ainda tiver um.
 *
 * @param n - Nó.
 */
function remover(n: Node) {
	n.parentNode?.removeChild(n);
}

/**
 * Insere `novo` logo depois de `ref`.
 *
 * @param novo - Nó inserido.
 * @param ref - Nó de referência.
 */
function inserirDepois(novo: Node, ref: Node) {
	ref.parentNode?.insertBefore(novo, ref.nextSibling);
}

/**
 * Preenche o modelo e devolve o `.docx`.
 *
 * @param c - Conteúdo gerado.
 * @param modelo - Arquivo Word do modelo.
 *
 * @returns O documento Word.
 */
export async function renderizar(c: ConteudoDocumento, modelo: ArquivoModelo): Promise<Buffer> {
	const zip = await JSZip.loadAsync(await readFile(arquivoModelo(modelo)));
	const entrada = zip.file("word/document.xml");
	if (!entrada) throw new Error("Modelo Word sem document.xml.");
	const doc = new DOMParser().parseFromString(await entrada.async("string"), "text/xml");
	const [body] = todos(doc.documentElement, "body");
	if (!body) throw new Error("Modelo Word sem corpo.");
	const criar = (nome: string) => doc.createElementNS(W, `w:${nome}`);
	const atributo = (e: Element, nome: string, v: string) => {
		e.setAttributeNS(W, `w:${nome}`, v);
	};
	const filho = (pai: Element, nome: string, primeiro = false) => {
		const existente = filhos(pai, nome)[0];
		if (existente) return existente;
		const novo = criar(nome);
		if (primeiro) pai.insertBefore(novo, pai.firstChild);
		else pai.appendChild(novo);
		return novo;
	};
	const pPr = (p: Element) => filho(p, "pPr", true);
	const propriedade = (p: Element, nome: string, v: string) => {
		atributo(filho(pPr(p), nome), "val", v);
	};

	/**
	 * Troca o texto do parágrafo mudando só o trecho diferente, que herda a formatação do primeiro
	 * run alterado. Parágrafo vazio perde a numeração.
	 *
	 * @param p - Parágrafo.
	 * @param valor - Texto novo.
	 */
	function trocarTexto(p: Element, valor: string) {
		if (!valor) {
			const [pr] = filhos(p, "pPr");
			const [numeracao] = pr ? filhos(pr, "numPr") : [];
			if (numeracao) remover(numeracao);
		}
		const ts = todos(p, "t");
		const antigo = ts.map((t) => t.textContent ?? "").join("");
		if (antigo === valor) return;
		if (!ts.length) {
			const r = criar("r"),
				t = criar("t");
			t.textContent = valor;
			r.appendChild(t);
			p.appendChild(r);
			return;
		}
		let ini = 0;
		while (ini < antigo.length && ini < valor.length && antigo[ini] === valor[ini]) ini++;
		let fim = 0;
		while (
			fim < antigo.length - ini &&
			fim < valor.length - ini &&
			antigo[antigo.length - 1 - fim] === valor[valor.length - 1 - fim]
		)
			fim++;
		let pos = 0,
			inserido = false;
		for (const t of ts) {
			const texto = t.textContent ?? "";
			const end = pos + texto.length;
			if (end >= ini && pos <= antigo.length - fim) {
				const antes = texto.slice(0, Math.max(0, Math.min(texto.length, ini - pos)));
				const corte = Math.max(0, antigo.length - fim - pos);
				const depois = corte < texto.length ? texto.slice(corte) : "";
				const novo = inserido ? "" : valor.slice(ini, valor.length - fim);
				t.textContent = antes + novo + depois;
				t.setAttributeNS(XML, "xml:space", "preserve");
				inserido = true;
			}
			pos = end;
		}
	}

	/**
	 * Aplica os destaques do parágrafo: títulos centralizados, nomes, papéis, valores, datas e
	 * prazos em negrito, endereço do imóvel sublinhado e campos do modelo base em vermelho. Os
	 * runs são divididos nos limites dos destaques.
	 *
	 * @param p - Parágrafo.
	 */
	function formatar(p: Element) {
		let texto = textoDe(p);
		if (!texto) return;
		const titulo = /^(CONTRATO|CL[ÁA]USULA)\b/i.test(texto);
		if (titulo) {
			propriedade(p, "jc", "center");
			propriedade(p, "keepNext", "1");
		}
		const qualificacao =
			/^([IVX]+\s*[–-]\s*(LOCADOR|LOCADORA|LOCAT|FIADOR)|IMÓVEL:)/i.test(texto) ||
			(c.semAdministradora && c.nomes.some((n) => n && texto.startsWith(n)));
		const endereco = texto.startsWith("Endereço do Imóvel:");
		const aluguel = texto.startsWith("Como aluguel mensal");
		const prazo = texto.startsWith("A presente locação terá");
		if (texto.trimStart().startsWith("Representados por sua administradora:")) {
			texto = texto.trimStart();
			trocarTexto(p, texto);
			const recuos = filhos(pPr(p), "ind");
			const tabs = filhos(p, "r").flatMap((r) => filhos(r, "tab"));
			[...recuos, ...tabs].forEach(remover);
		}
		const padroes = [
			/\b(?:LOCADOR(?:A|ES|AS)?|LOCAT[ÁA]RI[OA]S?|FIADOR(?:A|ES|AS)?|VENDEDOR(?:A|ES|AS)?|COMPRADOR(?:A|ES|AS)?)\b/gi,
			/e acumulados no período anual do \(IGPM ou IGP ou IPC, etc\.\)/gi,
		];
		const escapar = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
		if (qualificacao) {
			padroes.push(/^[IVX]+\s*[–-]/gi);
			for (const nome of c.nomes) if (nome) padroes.push(new RegExp(escapar(nome), "gi"));
		}
		if (aluguel)
			padroes.push(
				/no dia \d+ de todo mês mediante [^,]+/gi,
				/(?:já incluso|não incluso) o condomínio(?:, no valor de R\$\s*[\d.,]+)?(?:\s*\([^)]*\))?/gi,
				/Água (?:não )?inclusa e gás (?:não )?incluso/gi,
			);
		if (prazo) padroes.push(/\d+\s*\([^)]*\)\s*meses/gi);
		// Valores, datas e durações calculados ficam inteiramente em negrito.
		padroes.push(
			/R\$\s*[\d.,]+(?:\s*\([^)]*\))?/gi,
			/\d{2}\/\d{2}\/\d{4}(?:\s*\([^)]*\))?/gi,
			/\d+\s*\([^)]*\)\s*(?:meses|mês|dias|dia)\b/gi,
		);
		const trechos: Trecho[] = [];
		if (c.modeloBase)
			for (const m of texto.matchAll(/\[[^\]]+\]/g))
				trechos.push(
					{ inicio: m.index, fim: m.index + m[0].length, tipo: "campo" },
					{ inicio: m.index, fim: m.index + m[0].length, tipo: "negrito" },
				);
		for (const padrao of padroes)
			for (const m of texto.matchAll(padrao))
				trechos.push({ inicio: m.index, fim: m.index + m[0].length, tipo: "negrito" });
		if (endereco) {
			trechos.push({ inicio: 0, fim: "Endereço do Imóvel:".length, tipo: "rotulo" });
			const inicio = c.enderecoImovel ? texto.indexOf(c.enderecoImovel) : -1;
			if (inicio >= 0)
				trechos.push(
					{ inicio, fim: inicio + c.enderecoImovel.length, tipo: "endereco" },
					{ inicio, fim: inicio + c.enderecoImovel.length, tipo: "negrito" },
				);
		}
		if (titulo || (modelo !== "venda" && texto === c.local))
			trechos.push({ inicio: 0, fim: texto.length, tipo: "negrito" });
		const negritoFixo = qualificacao || endereco || aluguel || prazo || titulo;
		let offset = 0;
		for (const run of filhos(p, "r").filter((r) => filhos(r, "t").length)) {
			const [rPrOriginal] = filhos(run, "rPr");
			const parte = () => {
				const r = clonar(run, false);
				if (rPrOriginal) r.appendChild(clonar(rPrOriginal));
				return r;
			};
			for (const n of Array.from(run.childNodes)) {
				if (!elemento(n) || n.localName === "rPr") continue;
				if (n.localName !== "t") {
					const outro = parte();
					outro.appendChild(clonar(n));
					p.insertBefore(outro, run);
					continue;
				}
				const valor = n.textContent ?? "";
				const end = offset + valor.length;
				const cortes = [offset, end];
				for (const t of trechos) {
					if (t.inicio > offset && t.inicio < end) cortes.push(t.inicio);
					if (t.fim > offset && t.fim < end) cortes.push(t.fim);
				}
				const pontos = [...new Set(cortes)].sort((a, b) => a - b);
				for (let i = 0; i < pontos.length - 1; i++) {
					const de = pontos[i] ?? 0,
						ate = pontos[i + 1] ?? 0;
					const r = parte();
					const pr = filho(r, "rPr", true);
					const ativos = trechos.filter((t) => t.inicio <= de && t.fim >= ate);
					const tem = (tipo: Trecho["tipo"]) => ativos.some((t) => t.tipo === tipo);
					if (negritoFixo || ativos.length) {
						[...filhos(pr, "b"), ...filhos(pr, "bCs")].forEach(remover);
						for (const nome of ["b", "bCs"]) {
							const b = criar(nome);
							atributo(b, "val", tem("negrito") ? "1" : "0");
							pr.appendChild(b);
						}
					}
					if (c.modeloBase) {
						filhos(pr, "color").forEach(remover);
						const cor = criar("color");
						atributo(cor, "val", tem("campo") ? "FF0000" : "000000");
						pr.appendChild(cor);
					}
					if (endereco) {
						[...filhos(pr, "i"), ...filhos(pr, "iCs"), ...filhos(pr, "u")].forEach(remover);
						for (const nome of ["i", "iCs", "u"]) {
							const e = criar(nome);
							atributo(
								e,
								"val",
								nome === "u" ? (tem("endereco") ? "single" : "none") : tem("rotulo") ? "1" : "0",
							);
							pr.appendChild(e);
						}
					}
					const t = criar("t");
					t.setAttributeNS(XML, "xml:space", "preserve");
					t.textContent = valor.slice(de - offset, ate - offset);
					r.appendChild(t);
					p.insertBefore(r, run);
				}
				offset = end;
			}
			remover(run);
		}
	}

	const locacao = modelo !== "venda";
	const paras = filhos(body, "p");
	// O modelo contém formas minúsculas residuais sobre o texto da administradora.
	if (locacao)
		for (const p of paras)
			if (textoDe(p).includes("II – ADMINISTRADORA")) {
				for (const r of filhos(p, "r"))
					if (todos(r, "drawing").length || todos(r, "pict").length) remover(r);
			}
	const paragrafo = (i: number) => {
		const p = paras[i];
		if (!p) throw new Error(`Modelo Word sem o parágrafo ${String(i)}.`);
		return p;
	};
	for (const [i, v] of Object.entries(c.substituicoes)) trocarTexto(paragrafo(Number(i)), v);
	trocarTexto(paragrafo(c.dataIndice), c.local);
	trocarTexto(paragrafo(0), c.titulo);

	// Uma seção contínua por página evita a perda de margem na conversão pelo LibreOffice.
	if (locacao) {
		const secoes = todos(body, "sectPr");
		const primeira = secoes[0];
		if (primeira) {
			const unica = clonar(primeira);
			secoes.forEach(remover);
			body.appendChild(unica);
		}
	}
	// Remove quebras de seção forçadas, preservando cabeçalhos e margens.
	for (const secao of todos(body, "sectPr")) {
		atributo(filho(secao, "type"), "val", "continuous");
		filhos(secao, "pgNumType")[0]?.removeAttributeNS(W, "start");
	}
	for (const p of paras) {
		for (const b of todos(p, "br")) if (b.getAttributeNS(W, "type") === "page") remover(b);
		todos(p, "lastRenderedPageBreak").forEach(remover);
		const texto = textoDe(p);
		if (!texto) continue;
		propriedade(p, "pageBreakBefore", "0");
		propriedade(p, "keepNext", "0");
		propriedade(p, "keepLines", "0");
		if (locacao) propriedade(p, "contextualSpacing", "0");
		const espaco = filho(pPr(p), "spacing");
		atributo(espaco, "before", /^CL[ÁA]USULA/i.test(texto) ? "160" : "0");
		atributo(espaco, "after", locacao ? "240" : "120");
		formatar(p);
	}
	// Parágrafos vazios antes da data saem, salvo os que guardam imagens ou a seção.
	for (let i = 1; i < c.dataIndice; i++) {
		const p = paras[i];
		if (!p || textoDe(p) || !p.parentNode) continue;
		const sectPr = filhos(p, "pPr").some((pr) => filhos(pr, "sectPr").length);
		if (!todos(p, "drawing").length && !todos(p, "pict").length && !sectPr) remover(p);
	}
	for (const [i, v] of Object.entries(c.substituicoes)) if (v === "") remover(paragrafo(Number(i)));

	// Assinaturas: o primeiro bloco do modelo é o da administradora; as duas últimas linhas da
	// tabela formam o bloco de um par de assinantes, repetido para cada linha.
	const tabelas = filhos(body, "tbl");
	const [primeira] = tabelas;
	if (!primeira) throw new Error("Modelo Word sem tabela de assinaturas.");
	const modeloTabela = clonar(primeira);
	const linhas = filhos(modeloTabela, "tr");
	const blocoPar = linhas.slice(-2).map((l) => clonar(l));
	tabelas.forEach(remover);
	let ancora: Element = paragrafo(c.dataIndice);
	const administradora = clonar(modeloTabela);
	filhos(administradora, "tr").slice(2).forEach(remover);
	if (!c.semAdministradora) {
		inserirDepois(administradora, ancora);
		ancora = administradora;
	}
	for (const par of c.pares) {
		if (locacao && par.some((p) => p.papel === "Testemunha")) {
			const rotulo = criar("p");
			trocarTexto(rotulo, "Testemunhas:");
			propriedade(rotulo, "keepNext", "1");
			atributo(filho(pPr(rotulo), "spacing"), "before", "240");
			atributo(filho(pPr(rotulo), "spacing"), "after", "240");
			for (const r of filhos(rotulo, "r")) {
				const pr = filho(r, "rPr", true);
				atributo(filho(pr, "sz"), "val", "26");
				atributo(filho(pr, "b"), "val", "1");
			}
			inserirDepois(rotulo, ancora);
			ancora = rotulo;
		}
		const tabela = clonar(modeloTabela);
		filhos(tabela, "tr").forEach(remover);
		for (const l of blocoPar) tabela.appendChild(clonar(l));
		const [linhaRegua, linhaNomes] = filhos(tabela, "tr");
		if (locacao && linhaRegua)
			for (const p of todos(linhaRegua, "p")) atributo(filho(pPr(p), "spacing"), "before", "240");
		const celulas = linhaNomes ? filhos(linhaNomes, "tc") : [];
		for (const [lado, idx] of [
			[0, 0],
			[1, 2],
		] as const) {
			const pessoa = par[lado];
			const ps = celulas[idx] ? filhos(celulas[idx], "p") : [];
			for (const pn of ps) trocarTexto(pn, "");
			if (pessoa) {
				if (ps[0]) trocarTexto(ps[0], `${pessoa.nome} (${pessoa.papel})`);
				if (ps[1]) trocarTexto(ps[1], pessoa.documento);
			} else if (linhaRegua) {
				const regua = filhos(linhaRegua, "tc")[2];
				if (regua) todos(regua, "pict").forEach(remover);
			}
		}
		inserirDepois(tabela, ancora);
		ancora = tabela;
	}
	for (const tabela of filhos(body, "tbl")) {
		const trs = filhos(tabela, "tr");
		for (const tr of trs) atributo(filho(filho(tr, "trPr", true), "cantSplit"), "val", "1");
		for (const [idx, tr] of trs.entries())
			for (const p of todos(tr, "p")) {
				propriedade(p, "keepNext", idx < trs.length - 1 ? "1" : "0");
				propriedade(p, "keepLines", "1");
			}
		// As réguas VML de largura automática extrapolam a célula no Word: vira borda inferior.
		for (const p of todos(tabela, "p")) {
			const picts = filhos(p, "r").flatMap((r) => filhos(r, "pict"));
			if (!picts.length) continue;
			picts.forEach(remover);
			const bordas = criar("pBdr"),
				baixo = criar("bottom");
			atributo(baixo, "val", "single");
			atributo(baixo, "sz", "12");
			atributo(baixo, "color", "A0A0A0");
			bordas.appendChild(baixo);
			pPr(p).appendChild(bordas);
		}
	}
	if (!c.semAdministradora) {
		const [linha] = filhos(administradora, "tr");
		for (const p of linha ? todos(linha, "p") : [])
			atributo(filho(pPr(p), "spacing"), "before", locacao ? "960" : "720");
	}
	for (const tabela of filhos(body, "tbl"))
		for (const p of todos(tabela, "p")) {
			if (!textoDe(p).startsWith("CPF:")) continue;
			for (const r of filhos(p, "r").filter((r) => filhos(r, "t").length)) {
				const pr = filho(r, "rPr", true);
				[...filhos(pr, "b"), ...filhos(pr, "bCs")].forEach(remover);
				const b = criar("b");
				atributo(b, "val", "1");
				pr.appendChild(b);
			}
		}
	// As assinaturas antigas do modelo ficam substituídas pelos blocos preenchidos.
	for (const p of paras.slice(c.dataIndice + 1)) if (p.parentNode === body) body.removeChild(p);
	if (c.adicionais) {
		const p = clonar(paragrafo(64));
		trocarTexto(p, c.adicionais);
		body.insertBefore(p, paragrafo(c.dataIndice));
	}
	// Régua do texto: início em 0,25 cm e final em 18,75 cm, em qualquer tamanho de papel.
	for (const secao of todos(body, "sectPr")) {
		const [tamanho] = filhos(secao, "pgSz"),
			[margens] = filhos(secao, "pgMar");
		if (!tamanho || !margens) continue;
		if (locacao) {
			atributo(margens, "header", "0");
			atributo(margens, "top", String(Math.max(1700, Number(margens.getAttributeNS(W, "top")))));
		}
		const margem = Math.round((Number(tamanho.getAttributeNS(W, "w")) - 10800) / 2);
		if (margem > 0) {
			atributo(margens, "left", String(margem));
			atributo(margens, "right", String(margem));
		}
	}
	for (const p of todos(body, "p")) {
		const texto = textoDe(p);
		const espaco = filho(pPr(p), "spacing");
		atributo(espaco, "line", "276");
		atributo(espaco, "lineRule", "auto");
		for (const a of ["beforeLines", "afterLines", "beforeAutospacing", "afterAutospacing"])
			espaco.removeAttributeNS(W, a);
		if (p.parentNode !== body) continue;
		if (locacao && texto === c.local) propriedade(p, "jc", "right");
		const recuo = filho(pPr(p), "ind");
		for (const a of [
			"hanging",
			"leftChars",
			"rightChars",
			"firstLineChars",
			"hangingChars",
			"start",
			"end",
		])
			recuo.removeAttributeNS(W, a);
		atributo(recuo, "left", "142");
		atributo(recuo, "right", "170");
		atributo(recuo, "firstLine", "0");
		if (/^(CONTRATO|CL[ÁA]USULA)\b/i.test(texto.trimStart())) {
			trocarTexto(p, texto.trim());
			todos(p, "tab").forEach(remover);
			propriedade(p, "jc", "center");
			propriedade(p, "keepNext", "1");
			const clausula = /^CL[ÁA]USULA\b/i.test(texto.trimStart());
			atributo(espaco, "before", clausula ? "300" : "0");
			atributo(
				espaco,
				"after",
				clausula && locacao
					? "240"
					: /^(CONTRATO|CL[ÁA]USULA PRIMEIRA)\b/i.test(texto.trimStart())
						? "600"
						: "300",
			);
			// O espaço vem do parágrafo, não de quebras de linha herdadas.
			todos(p, "br").forEach(remover);
		}
	}
	if (locacao) {
		let aposClausula = false;
		for (const p of filhos(body, "p")) {
			if (aposClausula) {
				for (const run of filhos(p, "r")) {
					if (textoDe(run).trim()) break;
					todos(run, "br").forEach(remover);
				}
				atributo(filho(pPr(p), "spacing"), "before", "0");
			}
			aposClausula = /^CL[ÁA]USULA/.test(textoDe(p));
		}
		await ajustarCabecalhos(zip, doc);
	}
	if (c.modeloBase) for (const tabela of filhos(body, "tbl")) todos(tabela, "p").forEach(formatar);
	zip.file("word/document.xml", new XMLSerializer().serializeToString(doc));
	// Metadados de autoria herdados do arquivo original não vão no modelo para download.
	const core = zip.file("docProps/core.xml");
	if (c.modeloBase && core)
		zip.file(
			"docProps/core.xml",
			(await core.async("string")).replace(
				/<(dc:creator|cp:lastModifiedBy|dc:title|dc:subject|dc:description)(?: [^>]*)?>[\s\S]*?<\/\1>/g,
				"<$1></$1>",
			),
		);
	return zip.generateAsync({ type: "nodebuffer", compression: "DEFLATE" });
}
