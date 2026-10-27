// Preenche os modelos Word originais preservando estilos, cabeçalho, rodapé e o bloco de
// assinaturas. Cada parágrafo substituído mantém a formatação do trecho que muda; valores, datas,
// nomes e papéis ficam em negrito; o modelo base pinta os campos [ASSIM] de vermelho.
import { readFile } from "node:fs/promises";

import { DOMParser, XMLSerializer } from "@xmldom/xmldom";
import JSZip from "jszip";

import { ajustarCabecalhos } from "./layoutDocx";
import { arquivoModelo } from "./modelosContrato";

import type { ArquivoModelo } from "./modelosContrato";
import type { Assinante } from "./participantesContrato";

const NAMESPACE_WORD = "http://schemas.openxmlformats.org/wordprocessingml/2006/main";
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
 * @param nodo - Nó do documento.
 *
 * @returns Verdadeiro para elementos.
 */
function elemento(nodo: Node | null | undefined): nodo is Element {
	return nodo?.nodeType === 1;
}

/**
 * Filhos diretos com o nome no espaço do Word.
 *
 * @param pai - Elemento pai.
 * @param nome - Nome local (`p`, `r`, `t`...).
 *
 * @returns Os filhos, na ordem do documento.
 */
function filhos(pai: Element, nome: string): Element[] {
	return Array.from(pai.childNodes).filter(
		(nodo): nodo is Element =>
			elemento(nodo) && nodo.namespaceURI === NAMESPACE_WORD && nodo.localName === nome,
	);
}

/**
 * Descendentes com o nome no espaço do Word.
 *
 * @param pai - Elemento raiz da busca.
 * @param nome - Nome local.
 *
 * @returns Os descendentes, na ordem do documento.
 */
function todos(pai: Element, nome: string): Element[] {
	return Array.from(pai.getElementsByTagNameNS(NAMESPACE_WORD, nome));
}

/**
 * Texto visível de um parágrafo: a soma dos `w:t`.
 *
 * @param paragrafo - Parágrafo.
 *
 * @returns O texto.
 */
function textoDe(paragrafo: Element): string {
	return todos(paragrafo, "t")
		.map((noTexto) => noTexto.textContent ?? "")
		.join("");
}

/**
 * Cópia de um elemento.
 *
 * @param original - Elemento.
 * @param profundo - Copia também os filhos.
 *
 * @returns A cópia.
 */
function clonar(original: Element, profundo = true): Element {
	const copia = original.cloneNode(profundo);
	if (!elemento(copia)) throw new Error("Cópia inesperada no modelo Word.");
	return copia;
}

/**
 * Remove o nó do pai, se ainda tiver um.
 *
 * @param nodo - Nó.
 */
function remover(nodo: Node) {
	nodo.parentNode?.removeChild(nodo);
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
 * @param conteudo - Conteúdo gerado.
 * @param modelo - Arquivo Word do modelo.
 *
 * @returns O documento Word.
 */
export async function renderizar(
	conteudo: ConteudoDocumento,
	modelo: ArquivoModelo,
): Promise<Buffer> {
	const zip = await JSZip.loadAsync(await readFile(arquivoModelo(modelo)));
	const entrada = zip.file("word/document.xml");
	if (!entrada) throw new Error("Modelo Word sem document.xml.");
	const documento = new DOMParser().parseFromString(await entrada.async("string"), "text/xml");
	const [body] = todos(documento.documentElement, "body");
	if (!body) throw new Error("Modelo Word sem corpo.");
	const criar = (nome: string) => documento.createElementNS(NAMESPACE_WORD, `w:${nome}`);
	const atributo = (alvo: Element, nome: string, valor: string) => {
		alvo.setAttributeNS(NAMESPACE_WORD, `w:${nome}`, valor);
	};
	const filho = (pai: Element, nome: string, primeiro = false) => {
		const existente = filhos(pai, nome)[0];
		if (existente) return existente;
		const novo = criar(nome);
		if (primeiro) pai.insertBefore(novo, pai.firstChild);
		else pai.appendChild(novo);
		return novo;
	};
	const pPr = (paragrafo: Element) => filho(paragrafo, "pPr", true);
	const propriedade = (paragrafo: Element, nome: string, valor: string) => {
		atributo(filho(pPr(paragrafo), nome), "val", valor);
	};

	/**
	 * Troca o texto do parágrafo mudando só o trecho diferente, que herda a formatação do primeiro
	 * run alterado. Parágrafo vazio perde a numeração.
	 *
	 * @param paragrafo - Parágrafo.
	 * @param valor - Texto novo.
	 */
	function trocarTexto(paragrafo: Element, valor: string) {
		if (!valor) {
			const [propriedades] = filhos(paragrafo, "pPr");
			const [numeracao] = propriedades ? filhos(propriedades, "numPr") : [];
			if (numeracao) remover(numeracao);
		}
		const textos = todos(paragrafo, "t");
		const antigo = textos.map((noTexto) => noTexto.textContent ?? "").join("");
		if (antigo === valor) return;
		if (!textos.length) {
			const run = criar("r"),
				noTexto = criar("t");
			noTexto.textContent = valor;
			run.appendChild(noTexto);
			paragrafo.appendChild(run);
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
		for (const noTexto of textos) {
			const texto = noTexto.textContent ?? "";
			const end = pos + texto.length;
			if (end >= ini && pos <= antigo.length - fim) {
				const antes = texto.slice(0, Math.max(0, Math.min(texto.length, ini - pos)));
				const corte = Math.max(0, antigo.length - fim - pos);
				const depois = corte < texto.length ? texto.slice(corte) : "";
				const novo = inserido ? "" : valor.slice(ini, valor.length - fim);
				noTexto.textContent = antes + novo + depois;
				noTexto.setAttributeNS(XML, "xml:space", "preserve");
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
	 * @param paragrafo - Parágrafo.
	 */
	function formatar(paragrafo: Element) {
		let texto = textoDe(paragrafo);
		if (!texto) return;
		const titulo = /^(CONTRATO|CL[ÁA]USULA)\b/i.test(texto);
		if (titulo) {
			propriedade(paragrafo, "jc", "center");
			propriedade(paragrafo, "keepNext", "1");
		}
		const qualificacao =
			/^([IVX]+\s*[–-]\s*(LOCADOR|LOCADORA|LOCAT|FIADOR)|IMÓVEL:)/i.test(texto) ||
			(conteudo.semAdministradora && conteudo.nomes.some((nome) => nome && texto.startsWith(nome)));
		const endereco = texto.startsWith("Endereço do Imóvel:");
		const aluguel = texto.startsWith("Como aluguel mensal");
		const prazo = texto.startsWith("A presente locação terá");
		if (texto.trimStart().startsWith("Representados por sua administradora:")) {
			texto = texto.trimStart();
			trocarTexto(paragrafo, texto);
			const recuos = filhos(pPr(paragrafo), "ind");
			const tabs = filhos(paragrafo, "r").flatMap((run) => filhos(run, "tab"));
			[...recuos, ...tabs].forEach(remover);
		}
		const padroes = [
			/\b(?:LOCADOR(?:A|ES|AS)?|LOCAT[ÁA]RI[OA]S?|FIADOR(?:A|ES|AS)?|VENDEDOR(?:A|ES|AS)?|COMPRADOR(?:A|ES|AS)?)\b/gi,
			/e acumulados no período anual do \(IGPM ou IGP ou IPC, etc\.\)/gi,
		];
		const escapar = (literal: string) => literal.replaceAll(/[.*+?^${}()|[\]\\]/g, "\\$&");
		if (qualificacao) {
			padroes.push(/^[IVX]+\s*[–-]/gi);
			for (const nome of conteudo.nomes) if (nome) padroes.push(new RegExp(escapar(nome), "gi"));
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
		if (conteudo.modeloBase)
			for (const ocorrencia of texto.matchAll(/\[[^\]]+\]/g))
				trechos.push(
					{ inicio: ocorrencia.index, fim: ocorrencia.index + ocorrencia[0].length, tipo: "campo" },
					{
						inicio: ocorrencia.index,
						fim: ocorrencia.index + ocorrencia[0].length,
						tipo: "negrito",
					},
				);
		for (const padrao of padroes)
			for (const ocorrencia of texto.matchAll(padrao))
				trechos.push({
					inicio: ocorrencia.index,
					fim: ocorrencia.index + ocorrencia[0].length,
					tipo: "negrito",
				});
		if (endereco) {
			trechos.push({ inicio: 0, fim: "Endereço do Imóvel:".length, tipo: "rotulo" });
			const inicio = conteudo.enderecoImovel ? texto.indexOf(conteudo.enderecoImovel) : -1;
			if (inicio >= 0)
				trechos.push(
					{ inicio, fim: inicio + conteudo.enderecoImovel.length, tipo: "endereco" },
					{ inicio, fim: inicio + conteudo.enderecoImovel.length, tipo: "negrito" },
				);
		}
		if (titulo || (modelo !== "venda" && texto === conteudo.local))
			trechos.push({ inicio: 0, fim: texto.length, tipo: "negrito" });
		const negritoFixo = qualificacao || endereco || aluguel || prazo || titulo;
		let offset = 0;
		for (const run of filhos(paragrafo, "r").filter((candidato) => filhos(candidato, "t").length)) {
			const [rPrOriginal] = filhos(run, "rPr");
			const parte = () => {
				const copia = clonar(run, false);
				if (rPrOriginal) copia.appendChild(clonar(rPrOriginal));
				return copia;
			};
			for (const nodo of Array.from(run.childNodes)) {
				if (!elemento(nodo) || nodo.localName === "rPr") continue;
				if (nodo.localName !== "t") {
					const outro = parte();
					outro.appendChild(clonar(nodo));
					paragrafo.insertBefore(outro, run);
					continue;
				}
				const valor = nodo.textContent ?? "";
				const end = offset + valor.length;
				const cortes = [offset, end];
				for (const trecho of trechos) {
					if (trecho.inicio > offset && trecho.inicio < end) cortes.push(trecho.inicio);
					if (trecho.fim > offset && trecho.fim < end) cortes.push(trecho.fim);
				}
				const pontos = [...new Set(cortes)].sort((anterior, posterior) => anterior - posterior);
				const intervalos = pontos
					.slice(1)
					.map((ate, posicao) => ({ de: pontos[posicao] ?? ate, ate }));
				for (const { de, ate } of intervalos) {
					const novoRun = parte();
					const propriedades = filho(novoRun, "rPr", true);
					const ativos = trechos.filter((trecho) => trecho.inicio <= de && trecho.fim >= ate);
					const tem = (tipo: Trecho["tipo"]) => ativos.some((trecho) => trecho.tipo === tipo);
					if (negritoFixo || ativos.length) {
						[...filhos(propriedades, "b"), ...filhos(propriedades, "bCs")].forEach(remover);
						for (const nome of ["b", "bCs"]) {
							const negrito = criar(nome);
							atributo(negrito, "val", tem("negrito") ? "1" : "0");
							propriedades.appendChild(negrito);
						}
					}
					if (conteudo.modeloBase) {
						filhos(propriedades, "color").forEach(remover);
						const cor = criar("color");
						atributo(cor, "val", tem("campo") ? "FF0000" : "000000");
						propriedades.appendChild(cor);
					}
					if (endereco) {
						[
							...filhos(propriedades, "i"),
							...filhos(propriedades, "iCs"),
							...filhos(propriedades, "u"),
						].forEach(remover);
						for (const nome of ["i", "iCs", "u"]) {
							const estilo = criar(nome);
							atributo(
								estilo,
								"val",
								nome === "u" ?
									tem("endereco") ? "single"
									:	"none"
								: tem("rotulo") ? "1"
								: "0",
							);
							propriedades.appendChild(estilo);
						}
					}
					const noTexto = criar("t");
					noTexto.setAttributeNS(XML, "xml:space", "preserve");
					noTexto.textContent = valor.slice(de - offset, ate - offset);
					novoRun.appendChild(noTexto);
					paragrafo.insertBefore(novoRun, run);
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
		for (const paragrafo of paras)
			if (textoDe(paragrafo).includes("II – ADMINISTRADORA"))
				for (const run of filhos(paragrafo, "r"))
					if (todos(run, "drawing").length || todos(run, "pict").length) remover(run);
	const paragrafoDoModelo = (numero: number) => {
		const encontrado = paras[numero];
		if (!encontrado) throw new Error(`Modelo Word sem o parágrafo ${String(numero)}.`);
		return encontrado;
	};
	for (const [numero, texto] of Object.entries(conteudo.substituicoes))
		trocarTexto(paragrafoDoModelo(Number(numero)), texto);
	trocarTexto(paragrafoDoModelo(conteudo.dataIndice), conteudo.local);
	trocarTexto(paragrafoDoModelo(0), conteudo.titulo);

	// Uma seção contínua por página evita a perda de margem na conversão pelo LibreOffice.
	if (locacao) {
		const secoes = todos(body, "sectPr");
		const [primeiraSecao] = secoes;
		if (primeiraSecao) {
			const unica = clonar(primeiraSecao);
			secoes.forEach(remover);
			body.appendChild(unica);
		}
	}
	// Remove quebras de seção forçadas, preservando cabeçalhos e margens.
	for (const secao of todos(body, "sectPr")) {
		atributo(filho(secao, "type"), "val", "continuous");
		filhos(secao, "pgNumType")[0]?.removeAttributeNS(NAMESPACE_WORD, "start");
	}
	for (const paragrafo of paras) {
		for (const quebra of todos(paragrafo, "br"))
			if (quebra.getAttributeNS(NAMESPACE_WORD, "type") === "page") remover(quebra);
		todos(paragrafo, "lastRenderedPageBreak").forEach(remover);
		const texto = textoDe(paragrafo);
		if (!texto) continue;
		propriedade(paragrafo, "pageBreakBefore", "0");
		propriedade(paragrafo, "keepNext", "0");
		propriedade(paragrafo, "keepLines", "0");
		if (locacao) propriedade(paragrafo, "contextualSpacing", "0");
		const espaco = filho(pPr(paragrafo), "spacing");
		atributo(espaco, "before", /^CL[ÁA]USULA/i.test(texto) ? "160" : "0");
		atributo(espaco, "after", locacao ? "240" : "120");
		formatar(paragrafo);
	}
	// Parágrafos vazios antes da data saem, salvo os que guardam imagens ou a seção.
	for (const paragrafo of paras.slice(1, conteudo.dataIndice)) {
		if (textoDe(paragrafo) || !paragrafo.parentNode) continue;
		const sectPr = filhos(paragrafo, "pPr").some(
			(propriedades) => filhos(propriedades, "sectPr").length,
		);
		if (!todos(paragrafo, "drawing").length && !todos(paragrafo, "pict").length && !sectPr)
			remover(paragrafo);
	}
	for (const [numero, texto] of Object.entries(conteudo.substituicoes))
		if (texto === "") remover(paragrafoDoModelo(Number(numero)));

	// Assinaturas: o primeiro bloco do modelo é o da administradora; as duas últimas linhas da
	// tabela formam o bloco de um par de assinantes, repetido para cada linha.
	const tabelas = filhos(body, "tbl");
	const [primeira] = tabelas;
	if (!primeira) throw new Error("Modelo Word sem tabela de assinaturas.");
	const modeloTabela = clonar(primeira);
	const linhas = filhos(modeloTabela, "tr");
	const blocoPar = linhas.slice(-2).map((linha) => clonar(linha));
	tabelas.forEach(remover);
	let ancora: Element = paragrafoDoModelo(conteudo.dataIndice);
	const administradora = clonar(modeloTabela);
	filhos(administradora, "tr").slice(2).forEach(remover);
	if (!conteudo.semAdministradora) {
		inserirDepois(administradora, ancora);
		ancora = administradora;
	}
	for (const par of conteudo.pares) {
		if (locacao && par.some((pessoa) => pessoa.papel === "Testemunha")) {
			const rotulo = criar("p");
			trocarTexto(rotulo, "Testemunhas:");
			propriedade(rotulo, "keepNext", "1");
			atributo(filho(pPr(rotulo), "spacing"), "before", "240");
			atributo(filho(pPr(rotulo), "spacing"), "after", "240");
			for (const run of filhos(rotulo, "r")) {
				const propriedades = filho(run, "rPr", true);
				atributo(filho(propriedades, "sz"), "val", "26");
				atributo(filho(propriedades, "b"), "val", "1");
			}
			inserirDepois(rotulo, ancora);
			ancora = rotulo;
		}
		const tabela = clonar(modeloTabela);
		filhos(tabela, "tr").forEach(remover);
		for (const linha of blocoPar) tabela.appendChild(clonar(linha));
		const [linhaRegua, linhaNomes] = filhos(tabela, "tr");
		if (locacao && linhaRegua)
			for (const paragrafo of todos(linhaRegua, "p"))
				atributo(filho(pPr(paragrafo), "spacing"), "before", "240");
		const celulas = linhaNomes ? filhos(linhaNomes, "tc") : [];
		for (const [lado, coluna] of [
			[0, 0],
			[1, 2],
		] as const) {
			const pessoa = par[lado];
			const paragrafosCelula = celulas[coluna] ? filhos(celulas[coluna], "p") : [];
			for (const paragrafoCelula of paragrafosCelula) trocarTexto(paragrafoCelula, "");
			if (pessoa) {
				if (paragrafosCelula[0])
					trocarTexto(paragrafosCelula[0], `${pessoa.nome} (${pessoa.papel})`);
				if (paragrafosCelula[1]) trocarTexto(paragrafosCelula[1], pessoa.documento);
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
		for (const linhaTabela of trs)
			atributo(filho(filho(linhaTabela, "trPr", true), "cantSplit"), "val", "1");
		for (const [posicao, linhaTabela] of trs.entries())
			for (const paragrafo of todos(linhaTabela, "p")) {
				propriedade(paragrafo, "keepNext", posicao < trs.length - 1 ? "1" : "0");
				propriedade(paragrafo, "keepLines", "1");
			}
		// As réguas VML de largura automática extrapolam a célula no Word: vira borda inferior.
		for (const paragrafo of todos(tabela, "p")) {
			const picts = filhos(paragrafo, "r").flatMap((run) => filhos(run, "pict"));
			if (!picts.length) continue;
			picts.forEach(remover);
			const bordas = criar("pBdr"),
				baixo = criar("bottom");
			atributo(baixo, "val", "single");
			atributo(baixo, "sz", "12");
			atributo(baixo, "color", "A0A0A0");
			bordas.appendChild(baixo);
			pPr(paragrafo).appendChild(bordas);
		}
	}
	if (!conteudo.semAdministradora) {
		const [linha] = filhos(administradora, "tr");
		for (const paragrafo of linha ? todos(linha, "p") : [])
			atributo(filho(pPr(paragrafo), "spacing"), "before", locacao ? "960" : "720");
	}
	for (const tabela of filhos(body, "tbl"))
		for (const paragrafo of todos(tabela, "p")) {
			if (!textoDe(paragrafo).startsWith("CPF:")) continue;
			for (const run of filhos(paragrafo, "r").filter(
				(candidato) => filhos(candidato, "t").length,
			)) {
				const propriedades = filho(run, "rPr", true);
				[...filhos(propriedades, "b"), ...filhos(propriedades, "bCs")].forEach(remover);
				const negrito = criar("b");
				atributo(negrito, "val", "1");
				propriedades.appendChild(negrito);
			}
		}
	// As assinaturas antigas do modelo ficam substituídas pelos blocos preenchidos.
	for (const paragrafo of paras.slice(conteudo.dataIndice + 1))
		if (paragrafo.parentNode === body) body.removeChild(paragrafo);
	if (conteudo.adicionais) {
		const adicionais = clonar(paragrafoDoModelo(64));
		trocarTexto(adicionais, conteudo.adicionais);
		body.insertBefore(adicionais, paragrafoDoModelo(conteudo.dataIndice));
	}
	// Régua do texto: início em 0,25 cm e final em 18,75 cm, em qualquer tamanho de papel.
	for (const secao of todos(body, "sectPr")) {
		const [tamanho] = filhos(secao, "pgSz"),
			[margens] = filhos(secao, "pgMar");
		if (!tamanho || !margens) continue;
		if (locacao) {
			atributo(margens, "header", "0");
			atributo(
				margens,
				"top",
				String(Math.max(1700, Number(margens.getAttributeNS(NAMESPACE_WORD, "top")))),
			);
		}
		const margem = Math.round((Number(tamanho.getAttributeNS(NAMESPACE_WORD, "w")) - 10800) / 2);
		if (margem > 0) {
			atributo(margens, "left", String(margem));
			atributo(margens, "right", String(margem));
		}
	}
	for (const paragrafo of todos(body, "p")) {
		const texto = textoDe(paragrafo);
		const espaco = filho(pPr(paragrafo), "spacing");
		atributo(espaco, "line", "276");
		atributo(espaco, "lineRule", "auto");
		for (const nomeAtributo of [
			"beforeLines",
			"afterLines",
			"beforeAutospacing",
			"afterAutospacing",
		])
			espaco.removeAttributeNS(NAMESPACE_WORD, nomeAtributo);
		if (paragrafo.parentNode !== body) continue;
		if (locacao && texto === conteudo.local) propriedade(paragrafo, "jc", "right");
		const recuo = filho(pPr(paragrafo), "ind");
		for (const nomeAtributo of [
			"hanging",
			"leftChars",
			"rightChars",
			"firstLineChars",
			"hangingChars",
			"start",
			"end",
		])
			recuo.removeAttributeNS(NAMESPACE_WORD, nomeAtributo);
		atributo(recuo, "left", "142");
		atributo(recuo, "right", "170");
		atributo(recuo, "firstLine", "0");
		if (/^(CONTRATO|CL[ÁA]USULA)\b/i.test(texto.trimStart())) {
			trocarTexto(paragrafo, texto.trim());
			todos(paragrafo, "tab").forEach(remover);
			propriedade(paragrafo, "jc", "center");
			propriedade(paragrafo, "keepNext", "1");
			const clausula = /^CL[ÁA]USULA\b/i.test(texto.trimStart());
			atributo(espaco, "before", clausula ? "300" : "0");
			atributo(
				espaco,
				"after",
				clausula && locacao ? "240"
				: /^(CONTRATO|CL[ÁA]USULA PRIMEIRA)\b/i.test(texto.trimStart()) ? "600"
				: "300",
			);
			// O espaço vem do parágrafo, não de quebras de linha herdadas.
			todos(paragrafo, "br").forEach(remover);
		}
	}
	if (locacao) {
		let aposClausula = false;
		for (const paragrafo of filhos(body, "p")) {
			if (aposClausula) {
				for (const run of filhos(paragrafo, "r")) {
					if (textoDe(run).trim()) break;
					todos(run, "br").forEach(remover);
				}
				atributo(filho(pPr(paragrafo), "spacing"), "before", "0");
			}
			aposClausula = /^CL[ÁA]USULA/.test(textoDe(paragrafo));
		}
		await ajustarCabecalhos(zip, documento);
	}
	if (conteudo.modeloBase)
		for (const tabela of filhos(body, "tbl")) todos(tabela, "p").forEach(formatar);
	zip.file("word/document.xml", new XMLSerializer().serializeToString(documento));
	// Metadados de autoria herdados do arquivo original não vão no modelo para download.
	const core = zip.file("docProps/core.xml");
	if (conteudo.modeloBase && core)
		zip.file(
			"docProps/core.xml",
			(await core.async("string")).replaceAll(
				/<(dc:creator|cp:lastModifiedBy|dc:title|dc:subject|dc:description)(?: [^>]*)?>[\s\S]*?<\/\1>/g,
				"<$1></$1>",
			),
		);
	return zip.generateAsync({ type: "nodebuffer", compression: "DEFLATE" });
}
