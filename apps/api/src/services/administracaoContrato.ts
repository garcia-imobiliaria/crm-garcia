import { readFile } from "node:fs/promises";
import path from "node:path";

import { DOMParser, XMLSerializer } from "@xmldom/xmldom";
import JSZip from "jszip";

import { data, dinheiro } from "./extensoContrato";
import { concordancia } from "./participantesContrato";
import { documento } from "./qualificacaoContrato";
import { ErroContrato } from "./validacaoContrato";

import type { AdministrationData, AgreementData, AgreementParty, ContactRecord } from "@crm/shared";

import type { Executor } from "../tipos";

const W = "http://schemas.openxmlformats.org/wordprocessingml/2006/main";

/**
 * Captures registry data once, within the transaction that saves a rental version.
 *
 * @param db - Executor of the saving transaction.
 * @param d - Validated agreement data.
 *
 * @returns The snapshot, or `null` when the agreement has no administration.
 */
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
		if (!d.externo) pessoa = { ...(p as AgreementParty) };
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
		locadores.push({ pessoa, banco: { ...c.dados_bancarios } });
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
			!d.externo ?
				d.endereco_imovel
			:	[imovel?.endereco, imovel?.bairro, imovel?.cidade, imovel?.estado, imovel?.cep]
					.filter(Boolean)
					.join(", "),
		uso: !d.externo ? d.uso : "",
		assinatura:
			!d.externo ?
				d.assinatura
			:	new Intl.DateTimeFormat("sv-SE", { timeZone: "America/Sao_Paulo" }).format(new Date()),
		cidade_assinatura: !d.externo ? d.cidade_assinatura : "João Pessoa",
		testemunhas: !d.externo ? d.testemunhas : [],
	};
}

/**
 * Maps a registry contact into the immutable administration qualification.
 *
 * @param c - Contact row.
 *
 * @returns The party as the administration document qualifies it.
 */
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
			c.tipo_pessoa === "juridica" ? "feminino"
			: c.sexo === "masculino" || c.sexo === "feminino" ? c.sexo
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

/**
 * Replaces text inside an existing paragraph while retaining its paragraph/run style.
 *
 * @param p - Paragraph element (`w:p`).
 * @param s - New text.
 */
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

/**
 * Generates the administration document from the untouched agency model.
 *
 * @param d - Administration snapshot of the agreement version.
 *
 * @returns The filled DOCX.
 */
export async function wordAdministracao(d: AdministrationData): Promise<Buffer> {
	if (!d.locadores.length || !d.endereco_imovel || !d.assinatura || !d.aluguel)
		throw new ErroContrato(
			"Complete proprietários, endereço, aluguel e assinatura para gerar a administração.",
			422,
		);
	for (const { pessoa: p, banco: b } of d.locadores) {
		if (!p.nome || !p.tratamento || !(p.cpf || p.cnpj))
			throw new ErroContrato("Complete nome, sexo e CPF/CNPJ dos proprietários no contato.", 422);
		if (!b.banco || !b.agencia || !b.conta || !b.tipo || !b.titular || !b.documento)
			throw new ErroContrato(
				`Complete os dados bancários de repasse de ${p.nome} no contato e salve novamente o contrato.`,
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
	// Each owner receives the same original qualification block, in the same paragraph style.
	const anchor = ps[18]!.nextSibling;
	for (let i = 0; i < d.locadores.length; i++) {
		const p = d.locadores[i]!.pessoa;
		const lines = [
			`Nome: ${p.nome}${p.conjuge ? "; Cônjuge: " + p.conjuge.nome : ""}`,
			`Nacionalidade: ${p.nacionalidade}${p.conjuge ? "; " + p.conjuge.nacionalidade : ""}`,
			`${documento(p)}${p.conjuge ? "; " + documento(p.conjuge) : ""}`,
		];
		for (let j = 0; j < 3; j++) {
			const para = i === 0 ? ps[16 + j]! : (ps[16 + j]!.cloneNode(true) as Element);
			texto(para, lines[j]!);
			if (i > 0) body.insertBefore(para, anchor);
		}
	}
	rep(22, d.endereco_imovel);
	rep(26, `ALUGUEL: ${dinheiro(d.aluguel)}.`);
	const bankAnchor = ps[33]!.nextSibling;
	for (let i = 0; i < d.locadores.length; i++) {
		const b = d.locadores[i]!.banco;
		const lines = [
			`Agência: ${b.agencia}`,
			`Conta ${b.tipo}: ${b.conta}`,
			b.banco!,
			b.titular!,
			`CPF/CNPJ: ${b.documento}`,
		];
		for (let j = 0; j < 5; j++) {
			const p = i === 0 ? ps[29 + j]! : (ps[29 + j]!.cloneNode(true) as Element);
			texto(p, lines[j]!);
			if (i > 0) body.insertBefore(p, bankAnchor);
		}
	}
	rep(36, `Uso ou Finalidade: ${d.uso || "Conforme contrato de locação"}`);
	rep(49, original(49).replace(/R\$\s*xx\s*\(xx por extenso\)/i, dinheiro(d.aluguel)));
	rep(75, `${d.cidade_assinatura}, ${data(d.assinatura)}.`);
	const tables = filhos(body, "tbl"),
		signature = tables[0]!,
		witness = tables[1]!;
	const signatureTemplate = signature.cloneNode(true) as Element;
	function cell(table: Element, index: number, lines: string[]) {
		const cells = Array.from(table.getElementsByTagNameNS(W, "tc"));
		const target = cells[index]!;
		const paras = filhos(target, "p");
		for (let i = 0; i < Math.max(paras.length, lines.length); i++) {
			let p = paras[i];
			if (!p) {
				p = paras[0]!.cloneNode(true) as Element;
				target.appendChild(p);
			}
			texto(p, lines[i] ?? "");
		}
	}
	cell(signature, 5, []);
	let previous: Node = signature;
	for (const { pessoa: p } of d.locadores) {
		const t = signatureTemplate.cloneNode(true) as Element;
		cell(t, 3, [`${p.nome} (${concordancia("locador", [p]).termo})`, documento(p)]);
		cell(t, 5, p.conjuge ? [`${p.conjuge.nome} (Cônjuge)`, documento(p.conjuge)] : []);
		const separador = doc.createElementNS(W, "w:p");
		body.insertBefore(separador, previous.nextSibling);
		body.insertBefore(t, separador.nextSibling);
		previous = t;
	}
	for (let i = 0; i < 2; i++) {
		const t = d.testemunhas[i];
		cell(witness, i === 0 ? 3 : 5, [
			t?.nome || "Nome: ________________________",
			t?.cpf ? `CPF: ${t.cpf}` : "CPF: ________________________",
		]);
	}
	zip.file("word/document.xml", new XMLSerializer().serializeToString(doc));
	return zip.generateAsync({ type: "nodebuffer" });
}
