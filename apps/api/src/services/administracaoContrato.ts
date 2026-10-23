import { ajustarCabecalhos, manterAssinaturas } from "./layoutDocx";
import { readFile } from "node:fs/promises";
import path from "node:path";
import JSZip from "jszip";
import { DOMParser, XMLSerializer } from "@xmldom/xmldom";
import type { AdministrationData, AgreementData, AgreementParty, ContactRecord } from "@crm/shared";
import type { Executor } from "../tipos";
import { ErroContrato } from "./validacaoContrato";
import { dinheiro } from "./extensoContrato";
import { documento } from "./qualificacaoContrato";
import { concordancia } from "./participantesContrato";
const W = "http://schemas.openxmlformats.org/wordprocessingml/2006/main";

/** Captures registry data once, within the transaction that saves a rental version. */
export async function capturarAdministracao(
	db: Executor,
	d: AgreementData,
): Promise<AdministrationData | null> {
	if (d.modalidade !== "locacao" || !d.com_administracao) return null;
	const locadores: AdministrationData["locadores"] = [];
	for (const p of d.locadores) {
		const c = (await db.query<ContactRecord>("SELECT * FROM contatos WHERE id=$1", [p.contato_id]))
			.rows[0];
		if (!c) throw new ErroContrato("Proprietário não encontrado.", 404);
		let pessoa: AgreementParty;
		if (!d.externo || "garantia" in d) pessoa = { ...(p as AgreementParty) };
		else {
			pessoa = pessoaDoContato(c);
			const vinculo = (
				await db.query<{ parceiro_id: string }>(
					"SELECT parceiro_id FROM contato_conjuges WHERE contato_id=$1",
					[c.id],
				)
			).rows[0];
			if (vinculo) {
				const conjuge = (
					await db.query<ContactRecord>("SELECT * FROM contatos WHERE id=$1", [vinculo.parceiro_id])
				).rows[0];
				if (conjuge) pessoa.conjuge = pessoaDoContato(conjuge);
			}
		}
		const participacao = (
			await db.query<{ percentual: string | null }>(
				"SELECT percentual FROM imovel_proprietarios WHERE imovel_id=$1 AND contato_id=$2",
				[d.imovel_id, c.id],
			)
		).rows[0];
		locadores.push({
			pessoa,
			banco: {
				...c.dados_bancarios,
				repasse_metodo: c.dados_bancarios.repasse_metodo || "transferencia",
			},
			percentual: participacao?.percentual ?? null,
		});
	}
	const imovel = (
		await db.query<{
			endereco: string;
			bairro: string;
			cidade: string;
			estado: string;
			cep: string;
		}>(
			"SELECT concat_ws(', ',logradouro,numero,complemento) endereco,bairro,cidade,estado,cep FROM imoveis WHERE id=$1",
			[d.imovel_id],
		)
	).rows[0];
	return {
		locadores,
		aluguel: d.aluguel,
		endereco_imovel:
			!d.externo || "garantia" in d
				? d.endereco_imovel
				: [imovel?.endereco, imovel?.bairro, imovel?.cidade, imovel?.estado, imovel?.cep]
						.filter(Boolean)
						.join(", "),
		uso: !d.externo || "garantia" in d ? d.uso : "",
		assinatura:
			!d.externo || "garantia" in d
				? d.assinatura
				: new Intl.DateTimeFormat("sv-SE", { timeZone: "America/Sao_Paulo" }).format(new Date()),
		cidade_assinatura: !d.externo || "garantia" in d ? d.cidade_assinatura : "João Pessoa",
		testemunhas: !d.externo || "garantia" in d ? d.testemunhas : [],
	};
}

/** Maps a registry contact into the immutable administration qualification. */
function pessoaDoContato(c: ContactRecord): AgreementParty {
	const endereco = [
		c.endereco.logradouro,
		c.endereco.numero,
		c.endereco.complemento,
		c.endereco.bairro,
		c.endereco.cidade,
		c.endereco.estado,
		c.endereco.cep,
		c.endereco.pais,
	]
		.filter(Boolean)
		.join(", ");
	return {
		contato_id: c.id,
		nome: c.nome,
		tipo_pessoa: c.tipo_pessoa,
		tratamento:
			c.tipo_pessoa === "juridica"
				? "feminino"
				: c.sexo === "masculino" || c.sexo === "feminino"
					? c.sexo
					: "",
		cpf: c.cpf ?? "",
		cnpj: c.cnpj ?? "",
		rg: c.rg ?? "",
		orgao_expedidor: c.orgao_expedidor ?? "",
		representante: "",
		nacionalidade: c.nacionalidade ?? "",
		estado_civil: c.estado_civil ?? "",
		profissao: c.profissao ?? "",
		telefone: c.telefone ?? "",
		email: c.email ?? "",
		endereco,
		conjuge: null,
	};
}

/** Replaces text inside an existing paragraph while retaining its paragraph/run style. */
function texto(p: Element, s: string) {
	const doc = p.ownerDocument;
	const old = p.getElementsByTagNameNS(W, "r")[0];
	const run = doc.createElementNS(W, "w:r");
	const style = old?.getElementsByTagNameNS(W, "rPr")[0];
	if (style) run.appendChild(style.cloneNode(true));
	for (const child of Array.from(p.childNodes))
		if (child.nodeName !== "w:pPr") p.removeChild(child);
	const t = doc.createElementNS(W, "w:t");
	t.setAttribute("xml:space", "preserve");
	t.appendChild(doc.createTextNode(s));
	run.appendChild(t);
	p.appendChild(run);
}
function filhos(e: Element, n: string): Element[] {
	return Array.from(e.childNodes).filter(
		(x): x is Element =>
			x.nodeType === 1 && (x as Element).localName === n && (x as Element).namespaceURI === W,
	);
}

/** Generates the administration document from the untouched agency model. */
export async function wordAdministracao(
	d: AdministrationData,
	opcoes: { minuta?: boolean } = {},
): Promise<Buffer> {
	if (!d.locadores.length || !d.endereco_imovel || !d.assinatura || !d.aluguel)
		throw new ErroContrato(
			"Complete proprietários, endereço, aluguel e assinatura para gerar a administração.",
			422,
		);
	for (const { pessoa: p, banco: b } of d.locadores) {
		const metodo = b.repasse_metodo || d.repasse_metodo || "transferencia";
		if (!p.nome || !p.tratamento || !(p.cpf || p.cnpj))
			throw new ErroContrato("Complete nome, sexo e CPF/CNPJ dos proprietários no contato.", 422);
		if (
			!opcoes.minuta &&
			metodo === "transferencia" &&
			(!b.banco || !b.agencia || !b.conta || !b.tipo)
		)
			throw new ErroContrato(
				`Complete os dados bancários de repasse de ${p.nome} no contato e salve novamente o contrato.`,
				422,
			);
		if (!opcoes.minuta && metodo === "pix" && !b.pix)
			throw new ErroContrato(
				`Complete a chave Pix de repasse de ${p.nome} no contato e salve novamente o contrato.`,
				422,
			);
	}
	const zip = await JSZip.loadAsync(
		await readFile(path.resolve(import.meta.dirname, "../../modelos/contratos/administracao.docx")),
	);
	const doc = new DOMParser().parseFromString(
		await zip.file("word/document.xml")!.async("string"),
		"application/xml",
	);
	const body = doc.getElementsByTagNameNS(W, "body")[0]!;
	const ps = filhos(body, "p");
	const original = (i: number) =>
		Array.from(ps[i]!.getElementsByTagNameNS(W, "t"))
			.map((t) => t.textContent ?? "")
			.join("");
	const rep = (i: number, s: string) => texto(ps[i]!, s);
	const papel = concordancia(
		"locador",
		d.locadores.map((p) => p.pessoa),
	);
	rep(14, `II – ${papel.termo.toUpperCase()}:`);
	// Preserve original typography while repeating complete, separated owner blocks.
	const qualification = ps[16]!.cloneNode(true) as Element;
	for (const [i, { pessoa: p }] of d.locadores.entries()) {
		const lines = [
			`Nome: ${p.nome}${p.conjuge ? "; Cônjuge: " + p.conjuge.nome : ""}`,
			`Nacionalidade: ${p.nacionalidade || "[NACIONALIDADE]"}${p.conjuge ? "; " + (p.conjuge.nacionalidade || "[NACIONALIDADE DO CÔNJUGE]") : ""}`,
			`Estado civil: ${p.estado_civil || "[ESTADO CIVIL]"}`,
			`Profissão: ${p.profissao || "[PROFISSÃO]"}`,
			`Endereço: ${p.endereco || "[ENDEREÇO COMPLETO DO LOCADOR]"}`,
			`Telefone: ${p.telefone || "[TELEFONE DO LOCADOR]"}`,
			`${documento(p)}${p.conjuge ? "; " + documento(p.conjuge) : ""}`,
		];
		inserirBloco(body, ps[16]!, qualification, lines, i > 0, true);
	}
	for (const p of ps.slice(16, 19)) body.removeChild(p);
	rep(22, d.endereco_imovel);
	rep(26, `ALUGUEL: ${dinheiro(d.aluguel)}.`);
	dadosEmNegrito(ps[26]!);
	atributo(elemento(elemento(ps[28]!, "pPr"), "keepNext"), "val", "1");
	const paymentTemplate = ps[29]!.cloneNode(true) as Element;
	const labels: Record<string, string> = {
		transferencia: "Transferência bancária",
		pix: "Pix",
		dinheiro: "Dinheiro",
		cheque: "Cheque",
		boleto: "Boleto",
	};
	for (const [i, { pessoa: p, banco: b, percentual }] of d.locadores.entries()) {
		const metodo = b.repasse_metodo || d.repasse_metodo || "transferencia";
		const share =
			percentual != null && Number.isFinite(Number(percentual))
				? new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 2 }).format(Number(percentual))
				: "[PERCENTUAL DE REPASSE]";
		const lines = [`${p.nome} - ${share}%`, `Forma de repasse: ${labels[metodo]}`];
		if (metodo === "pix") lines.push(`Chave Pix: ${b.pix || "[CHAVE PIX]"}`);
		if (metodo === "transferencia")
			lines.push(
				`Banco: ${b.banco || "[BANCO]"}`,
				`Agência: ${b.agencia || "[AGÊNCIA]"}`,
				`Conta ${b.tipo || "[TIPO DA CONTA]"}: ${b.conta || "[NÚMERO DA CONTA]"}`,
			);
		inserirBloco(body, ps[29]!, paymentTemplate, lines, i > 0);
	}
	for (const p of ps.slice(29, 34)) body.removeChild(p);
	rep(36, `Uso ou Finalidade: ${d.uso || "Conforme contrato de locação"}`);
	dadosEmNegrito(ps[36]!);
	rep(49, original(49).replace(/R\$\s*xx\s*\(xx por extenso\)/i, dinheiro(d.aluguel)));
	rep(
		75,
		`${d.cidade_assinatura}, ${new Intl.DateTimeFormat("pt-BR", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(`${d.assinatura}T12:00:00Z`))}.`,
	);
	formatarData(ps[75]!);
	await assinaturasLocacao(
		doc,
		ps[75]!,
		d.locadores.map(({ pessoa: p }) => [
			{ nome: `${p.nome} (${concordancia("locador", [p]).termo})`, documento: documento(p) },
			...(p.conjuge
				? [{ nome: `${p.conjuge.nome} (Cônjuge)`, documento: documento(p.conjuge) }]
				: []),
		]),
		d.testemunhas.map((t) => ({
			nome: `${t.nome} (Testemunha)`,
			documento: t.cpf ? `CPF: ${t.cpf}` : "CPF:",
		})),
	);
	destacarCampos(doc);
	await ajustarCabecalhos(zip, doc);
	manterAssinaturas(doc);
	zip.file("word/document.xml", new XMLSerializer().serializeToString(doc));
	return zip.generateAsync({ type: "nodebuffer" });
}

/** Editable base derived from the supplied original, with no registry lookup or personal data. */
export async function wordAdministracaoBase(): Promise<Buffer> {
	const zip = await JSZip.loadAsync(
		await readFile(path.resolve(import.meta.dirname, "../../modelos/contratos/administracao.docx")),
	);
	const doc = new DOMParser().parseFromString(
		await zip.file("word/document.xml")!.async("string"),
		"application/xml",
	);
	const ps = filhos(doc.getElementsByTagNameNS(W, "body")[0]!, "p");
	const values: Record<number, string> = {
		14: "II – LOCADOR(A):",
		16: "Nome: [NOME COMPLETO DO PROPRIETÁRIO]",
		17: "Nacionalidade: [NACIONALIDADE DO PROPRIETÁRIO]",
		18: "CPF/CNPJ: [CPF OU CNPJ DO PROPRIETÁRIO]",
		22: "[ENDEREÇO COMPLETO DO IMÓVEL]",
		26: "ALUGUEL: R$ [VALOR DO ALUGUEL] ([VALOR DO ALUGUEL POR EXTENSO]).",
		29: "Agência: [AGÊNCIA]",
		30: "Conta [TIPO DA CONTA]: [NÚMERO DA CONTA]",
		31: "[BANCO]",
		32: "[NOME COMPLETO DO TITULAR]",
		33: "CPF/CNPJ: [DOCUMENTO DO TITULAR]",
		36: "Uso ou Finalidade: [RESIDENCIAL OU COMERCIAL]",
		75: "[CIDADE], [DATA DA ASSINATURA POR EXTENSO].",
	};
	for (const [i, t] of Object.entries(values)) texto(ps[Number(i)]!, t);
	const clause = ps[49]!;
	texto(
		clause,
		Array.from(clause.getElementsByTagNameNS(W, "t"))
			.map((t) => t.textContent ?? "")
			.join("")
			.replace(
				/R\$\s*xx\s*\(xx por extenso\)/i,
				"R$ [VALOR DO ALUGUEL] ([VALOR DO ALUGUEL POR EXTENSO])",
			),
	);
	const tables = Array.from(doc.getElementsByTagNameNS(W, "tbl"));
	tables.forEach((tbl, index) =>
		Array.from(tbl.getElementsByTagNameNS(W, "p")).forEach((p) => {
			const t = Array.from(p.getElementsByTagNameNS(W, "t"))
				.map((x) => x.textContent ?? "")
				.join("");
			if (/nome completo/i.test(t))
				texto(p, index === 0 ? "[NOME COMPLETO DO PROPRIETÁRIO]" : "[NOME COMPLETO DA TESTEMUNHA]");
			else if (/CPF: ?cpf/i.test(t))
				texto(p, index === 0 ? "CPF: [CPF DO PROPRIETÁRIO]" : "CPF: [CPF DA TESTEMUNHA]");
		}),
	);
	const body = doc.getElementsByTagNameNS(W, "body")[0]!;
	inserirBloco(
		body,
		ps[18]!,
		ps[16]!,
		[
			"Estado civil: [ESTADO CIVIL]",
			"Profissão: [PROFISSÃO]",
			"Endereço: [ENDEREÇO COMPLETO DO LOCADOR]",
			"Telefone: [TELEFONE DO LOCADOR]",
		],
		false,
		true,
	);
	for (const p of [...ps.slice(16, 19), ps[26]!, ...ps.slice(29, 32), ps[36]!]) dadosEmNegrito(p);
	for (const p of ps.slice(32, 34)) body.removeChild(p);
	inserirBloco(
		body,
		ps[29]!,
		ps[29]!,
		[
			"[NOME COMPLETO DO PROPRIETÁRIO] - [PERCENTUAL DE REPASSE]%",
			"Forma de repasse: [MÉTODO DE REPASSE]",
			"Chave Pix: [CHAVE PIX SE O REPASSE FOR PIX; REMOVER DADOS BANCÁRIOS NESSA OPÇÃO]",
		],
		false,
	);
	formatarData(ps[75]!);
	await assinaturasLocacao(
		doc,
		ps[75]!,
		[
			[
				{ nome: "[NOME COMPLETO DO PROPRIETÁRIO]", documento: "CPF: [CPF DO PROPRIETÁRIO]" },
				{ nome: "[NOME DO CÔNJUGE SE HOUVER]", documento: "CPF: [CPF DO CÔNJUGE]" },
			],
		],
		[1, 2].map(() => ({
			nome: "[NOME COMPLETO DA TESTEMUNHA] (Testemunha)",
			documento: "CPF: [CPF DA TESTEMUNHA]",
		})),
	);
	destacarCampos(doc);
	await ajustarCabecalhos(zip, doc);
	manterAssinaturas(doc);
	zip.file("word/document.xml", new XMLSerializer().serializeToString(doc));
	return zip.generateAsync({ type: "nodebuffer" });
}

/** Highlight incomplete data without changing known values or the source typography. */
function destacarCampos(doc: Document) {
	// Color only replacement fields, preserving every paragraph and font style from the source.
	for (const run of Array.from(doc.getElementsByTagNameNS(W, "r"))) {
		const t = Array.from(run.getElementsByTagNameNS(W, "t"))
			.map((x) => x.textContent ?? "")
			.join("");
		if (!t.includes("[")) continue;
		const parent = run.parentNode!;
		for (const part of t.split(/(\[[^\]]+\])/).filter(Boolean)) {
			const r = run.cloneNode(true) as Element;
			for (const child of Array.from(r.childNodes))
				if (child.nodeName !== "w:rPr") r.removeChild(child);
			let style = r.getElementsByTagNameNS(W, "rPr")[0];
			if (!style) {
				style = doc.createElementNS(W, "w:rPr");
				r.appendChild(style);
			}
			if (part.startsWith("[")) {
				for (const color of Array.from(style.getElementsByTagNameNS(W, "color")))
					style.removeChild(color);
				const color = doc.createElementNS(W, "w:color");
				color.setAttribute("w:val", "FF0000");
				style.appendChild(color);
			}
			const node = doc.createElementNS(W, "w:t");
			node.setAttribute("xml:space", "preserve");
			node.appendChild(doc.createTextNode(part));
			r.appendChild(node);
			parent.insertBefore(r, run);
		}
		parent.removeChild(run);
	}
}

/** Gets or creates a direct Word child. */
function elemento(p: Element, name: string): Element {
	const existing = filhos(p, name)[0];
	if (existing) return existing;
	const el = p.ownerDocument.createElementNS(W, `w:${name}`);
	if (name === "pPr" || name === "rPr") p.insertBefore(el, p.firstChild);
	else p.appendChild(el);
	return el;
}
function atributo(p: Element, name: string, value: string) {
	p.setAttributeNS(W, `w:${name}`, value);
}
function negrito(p: Element) {
	for (const tag of ["b", "bCs"])
		atributo(elemento(elemento(elemento(p, "pPr"), "rPr"), tag), "val", "1");
	for (const r of filhos(p, "r"))
		for (const tag of ["b", "bCs"]) atributo(elemento(elemento(r, "rPr"), tag), "val", "1");
}

/** Labels stay regular; only the values after each colon are bold. */
function dadosEmNegrito(p: Element) {
	const text = Array.from(p.getElementsByTagNameNS(W, "t"))
		.map((t) => t.textContent ?? "")
		.join("");
	const template = filhos(p, "r")[0];
	for (const r of filhos(p, "r")) p.removeChild(r);
	for (const tag of ["b", "bCs"])
		atributo(elemento(elemento(elemento(p, "pPr"), "rPr"), tag), "val", "0");
	const pattern = /(^[^:]+:\s*|;\s*(?:Cônjuge|CPF|CNPJ):\s*)/g;
	let cursor = 0;
	const append = (text: string, bold: boolean) => {
		if (!text) return;
		const r = template
			? (template.cloneNode(true) as Element)
			: p.ownerDocument.createElementNS(W, "w:r");
		for (const child of Array.from(r.childNodes))
			if (child.nodeName !== "w:rPr") r.removeChild(child);
		for (const tag of ["b", "bCs"])
			atributo(elemento(elemento(r, "rPr"), tag), "val", bold ? "1" : "0");
		const t = p.ownerDocument.createElementNS(W, "w:t");
		t.setAttribute("xml:space", "preserve");
		t.appendChild(p.ownerDocument.createTextNode(text));
		r.appendChild(t);
		p.appendChild(r);
	};
	for (const match of text.matchAll(pattern)) {
		append(text.slice(cursor, match.index), true);
		append(match[0], false);
		cursor = match.index + match[0].length;
	}
	append(text.slice(cursor), true);
}
function formatarData(p: Element) {
	atributo(elemento(elemento(p, "pPr"), "jc"), "val", "right");
	negrito(p);
}
function inserirBloco(
	body: Element,
	anchor: Element,
	template: Element,
	lines: string[],
	space: boolean,
	bold = false,
) {
	for (const [j, line] of lines.entries()) {
		const p = template.cloneNode(true) as Element;
		texto(p, line);
		const pr = elemento(p, "pPr"),
			spacing = elemento(pr, "spacing");
		atributo(spacing, "before", space && j === 0 ? "240" : "0");
		atributo(spacing, "after", "0");
		atributo(elemento(pr, "keepNext"), "val", j < lines.length - 1 ? "1" : "0");
		if (bold || line.includes(":")) dadosEmNegrito(p);
		body.insertBefore(p, anchor);
	}
}

/** Reuses the rental signature cells, fonts and spacing, including adjacent spouses. */
async function assinaturasLocacao(
	doc: Document,
	date: Element,
	owners: { nome: string; documento: string }[][],
	witnesses: { nome: string; documento: string }[],
) {
	const zip = await JSZip.loadAsync(
		await readFile(path.resolve(import.meta.dirname, "../../modelos/contratos/fiador.docx")),
	);
	const source = new DOMParser().parseFromString(
		await zip.file("word/document.xml")!.async("string"),
		"text/xml",
	);
	const template = source.getElementsByTagNameNS(W, "tbl")[0]!;
	const body = date.parentNode!;
	for (let node = date.nextSibling; node;) {
		const next = node.nextSibling;
		if (node.nodeName !== "w:sectPr") body.removeChild(node);
		node = next;
	}
	let previous: Node = date;
	const insert = (node: Node) => {
		body.insertBefore(node, previous.nextSibling);
		previous = node;
	};
	const groups = [
		null,
		...owners,
		[0, 1].map(
			(i) =>
				witnesses[i] ?? {
					nome: "(Testemunha)",
					documento: "CPF:",
				},
		),
	];
	for (const [index, pair] of groups.entries()) {
		if (index === groups.length - 1) {
			const label = doc.createElementNS(W, "w:p");
			texto(label, "Testemunhas:");
			negrito(label);
			atributo(elemento(elemento(label, "pPr"), "keepNext"), "val", "1");
			const sp = elemento(elemento(label, "pPr"), "spacing");
			atributo(sp, "before", "240");
			atributo(sp, "after", "240");
			for (const r of filhos(label, "r")) {
				atributo(elemento(elemento(r, "rPr"), "sz"), "val", "26");
				for (const key of ["ascii", "hAnsi", "eastAsia", "cs"])
					atributo(elemento(elemento(r, "rPr"), "rFonts"), key, "Arial Narrow");
			}
			insert(label);
		}
		const table = doc.importNode(template, true);
		const rows = filhos(table, "tr");
		for (const row of pair ? rows.slice(0, -2) : rows.slice(2)) table.removeChild(row);
		const [rule, names] = filhos(table, "tr");
		for (const [side, idx] of [0, 2].entries()) {
			const cell = filhos(names!, "tc")[idx]!;
			if (pair) {
				const person = pair[side];
				const ps = filhos(cell, "p");
				ps.forEach((p, j) =>
					texto(p, j === 0 ? (person?.nome ?? "") : j === 1 ? (person?.documento ?? "") : ""),
				);
			}
			const hasName = Array.from(cell.getElementsByTagNameNS(W, "t")).some((t) =>
				t.textContent?.trim(),
			);
			const ruleCell = filhos(rule!, "tc")[idx]!;
			for (const p of Array.from(ruleCell.getElementsByTagNameNS(W, "p"))) {
				for (const pict of Array.from(p.getElementsByTagNameNS(W, "pict")))
					pict.parentNode!.removeChild(pict);
				if (hasName) {
					const pr = elemento(p, "pPr"),
						border = elemento(elemento(pr, "pBdr"), "bottom");
					for (const [k, v] of Object.entries({ val: "single", sz: "12", color: "A0A0A0" }))
						atributo(border, k, v);
					atributo(elemento(pr, "spacing"), "before", index === 0 ? "960" : "240");
				}
			}
		}
		for (const p of Array.from(table.getElementsByTagNameNS(W, "p"))) {
			const sp = elemento(elemento(p, "pPr"), "spacing");
			atributo(sp, "line", "276");
			atributo(sp, "lineRule", "auto");
			{
				const styles = [
					elemento(elemento(p, "pPr"), "rPr"),
					...filhos(p, "r").map((r) => elemento(r, "rPr")),
				];
				for (const style of styles)
					for (const key of ["ascii", "hAnsi", "eastAsia", "cs"])
						atributo(
							elemento(style, "rFonts"),
							key,
							index === groups.length - 1 ? "Times New Roman" : "Arial Narrow",
						);
			}
			if (p.textContent?.startsWith("CPF:")) negrito(p);
		}
		// Remove unused empty paragraphs while keeping one per cell.
		for (const cell of Array.from(table.getElementsByTagNameNS(W, "tc"))) {
			const ps = filhos(cell, "p");
			for (const p of ps.slice(1))
				if (!p.textContent?.trim() && !p.getElementsByTagNameNS(W, "pBdr").length)
					cell.removeChild(p);
		}
		insert(table);
	}
}
