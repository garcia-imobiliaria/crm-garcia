import {
	ambientesDaVistoria,
	caracteristicaDaVistoria,
	distribuirMobilia,
	inspectionFurnitureSchema,
} from "@crm/shared";
import JSZip from "jszip";
import { readFile } from "node:fs/promises";
import layouts from "../../modelos/vistorias/layout.json";
import referencias from "../../modelos/vistorias/referencias.json";
import { ErroContrato } from "./validacaoContrato";

interface ImovelVistoria {
	tipo_imovel: string | null;
	mobiliado: boolean | null;
	quartos: number | null;
	suites: number | null;
	banheiros: number | null;
	vagas_garagem: number | null;
	dados_complementares?: Record<string, unknown> | null;
	caracteristicas: { codigo: string; nome: string; categoria: string; grupo?: string | null }[];
}

/** One physical room, paired with its suite through grupo. */
export interface AmbienteVistoria {
	nome: string;
	itens: string[];
	grupo: string;
}

/** Ordered checklist without assessment data. */
export interface PlanoVistoria {
	modelo: string;
	ambientes: AmbienteVistoria[];
}

/** Minimal identification printed on the visit form. */
export interface IdentificacaoVistoria {
	endereco: string;
	locadores: string;
	locatarios: string;
}
const normalizar = (s: string) =>
	s
		.normalize("NFD")
		.replace(/[\u0300-\u036f]/g, "")
		.toLowerCase();

/**
 * Expands actual inventory. Totals include suite rooms and bathrooms; no shared amenities.
 *
 * @param p - Current property inventory.
 *
 * @returns Ordered room groups.
 */
export function planejarVistoria(p: ImovelVistoria): PlanoVistoria {
	const d = p.dados_complementares ?? {},
		tipo = normalizar(p.tipo_imovel ?? ""),
		uso = normalizar(String(d.uso ?? ""));
	const casa = tipo.includes("casa"),
		flat = tipo.includes("flat"),
		kitnet = /kitnet|quitinete/.test(tipo),
		apartamento = tipo.includes("apartamento") || flat || kitnet,
		loja = tipo === "loja" || tipo.replaceAll("_", " ") === "ponto comercial";
	if (!casa && !apartamento && !loja)
		throw new ErroContrato(
			"Ainda não há modelo de vistoria para este tipo de imóvel. Use casa, apartamento, flat, kitnet ou loja.",
			422,
		);
	const comercial = loja || uso.includes("comercial"),
		modelo = loja
			? "Loja comercial"
			: casa && comercial
				? "Casa comercial"
				: `${casa ? "Casa" : flat ? "Flat" : kitnet ? "Kitnet" : "Apartamento"} ${p.mobiliado ? "" : "não "}mobiliad${casa ? "a" : "o"}`;
	const bases = referencias[`${casa ? "casa" : "apartamento"}_nao_mobiliado`] as Record<
		string,
		string[]
	>;
	const qtd = (v: unknown) => {
		if (v === null || v === undefined || v === "") return 0;
		if (typeof v !== "number" || !Number.isInteger(v) || v < 0 || v > 50)
			throw new ErroContrato("Revise a quantidade de ambientes (0 a 50 por tipo).", 422);
		return v;
	};
	const features = p.caracteristicas.filter(caracteristicaDaVistoria);
	const aliases: Record<string, string[]> = {
		salas: ["sala_estar", "sala_tv", "sala_tv_integrada"],
		cozinhas: ["cozinha", "cozinha_integrada_area_servico"],
		varandas: ["varanda", "varanda_gourmet"],
		terracos: ["terraco"],
		areas_servico: ["area_servico"],
		dependencias: ["dependencia"],
		quintais: ["quintal"],
		lavabos: ["lavabo"],
	};
	const quantidade = (campo: string) => {
		if (d[campo] != null) return qtd(d[campo]);
		return features.some((f) => aliases[campo]?.includes(f.codigo)) ? 1 : 0;
	};
	const quartos = qtd(p.quartos),
		suites = qtd(p.suites),
		banheiros = qtd(p.banheiros),
		lavabos = quantidade("lavabos");
	if (suites > quartos || suites + lavabos > banheiros)
		throw new ErroContrato(
			"Os totais de quartos e banheiros devem incluir as suítes; banheiros também incluem lavabos.",
			422,
		);
	const rooms = ambientesDaVistoria(p);
	const basic = bases.Sala!.slice(0, 10);
	const catalogo: Record<string, readonly string[]> = {
		fachada: bases.Fachada ?? basic,
		loja: [
			"Vitrine e vidros",
			"Porta/fechadura",
			"Portão de enrolar",
			"Calçada e acesso",
			"Pontos de luz",
			"Pintura",
		],
		salas: basic,
		cozinhas: bases.Cozinha!,
		areas_servico: bases["Área de Serviço"]!,
		varandas: bases.Varanda ?? basic,
		terracos: bases.Varanda ?? basic,
		quintais: referencias.casa_nao_mobiliado["Quintal Frente"],
		dependencias: basic,
		quartos: bases.Quarto!,
		banheiros: bases.Banheiro!,
		lavabos: bases.Lavabo!,
		vagas: ["Piso e demarcação", "Pintura", "Iluminação", "Acesso", "Portão/controle"],
	};
	for (const [campo, codigos] of Object.entries(aliases))
		if (quantidade(campo) === 0 && features.some((f) => codigos.includes(f.codigo)))
			throw new ErroContrato(`Revise ${campo}: há ambiente selecionado com quantidade zero.`, 422);
	for (const [codigo, total] of [
		["quarto", quartos],
		["suite_master", suites],
	] as const)
		if (!total && features.some((f) => f.codigo === codigo))
			throw new ErroContrato(
				"Informe a quantidade de quartos e suítes em Adicionar características.",
				422,
			);
	const saved = inspectionFurnitureSchema.safeParse(d.vistoria_mobilia ?? {});
	const distribuicao = distribuirMobilia(rooms, features, saved.success ? saved.data : {});
	const ambientes: AmbienteVistoria[] = rooms.map((room) => ({
		nome: room.nome,
		grupo: room.grupo,
		itens: [
			...new Set([
				...(catalogo[room.tipo] ?? basic),
				...(p.mobiliado
					? (distribuicao[room.id] ?? []).flatMap(
							(code) => features.find((f) => f.codigo === code)?.nome ?? [],
						)
					: []),
			]),
			"",
			"",
			"",
		],
	}));
	if (!ambientes.length)
		throw new ErroContrato(
			"Informe os ambientes do imóvel em Adicionar características antes de gerar a vistoria.",
			422,
		);
	if (ambientes.length > 120)
		throw new ErroContrato("Revise a quantidade total de ambientes (máximo 120).", 422);
	return { modelo, ambientes };
}
const xml = (s: string) =>
	s
		.split("")
		.filter((c) => c.charCodeAt(0) >= 32 || "\t\n\r".includes(c))
		.join("")
		.replaceAll("&", "&amp;")
		.replaceAll("<", "&lt;")
		.replaceAll(">", "&gt;")
		.replaceAll('"', "&quot;");
const head = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
const ns = "http://schemas.openxmlformats.org/spreadsheetml/2006/main";

/**
 * Editable OOXML checklist: blank assessment cells and three handwriting rows per section.
 *
 * @param plano - Actual room groups.
 * @param id - Identification to print.
 *
 * @returns Editable Excel file.
 */
export async function planilhaVistoria(
	plano: PlanoVistoria,
	id: IdentificacaoVistoria,
): Promise<Buffer> {
	const casa = /casa/i.test(plano.modelo);
	const chave: keyof typeof layouts = `${casa ? "casa" : "apartamento"}_${/não|comercial/i.test(plano.modelo) ? "nao_mobiliado" : "mobiliado"}`;
	const layout = layouts[chave];
	const zip = new JSZip();
	// Preserve original fonts, fills and borders. Only variable cells need wrapping.
	let estilos = layout.estilos;
	const count = Number(/<cellXfs count="(\d+)"/.exec(estilos)![1]);
	const xfs = estilos
		.split("<cellXfs")[1]!
		.split("</cellXfs>")[0]!
		.match(/<xf\b[^>]*\/>|<xf\b[^>]*>[\s\S]*?<\/xf>/g)!;
	const adapt = (style: number, alignment: string) => {
		const original = xfs[style]!;
		return original.includes("<alignment")
			? original.replace(/<alignment[^>]*\/>/, alignment)
			: original.endsWith("/>")
				? original.slice(0, -2) + `>${alignment}</xf>`
				: original.replace("</xf>", alignment + "</xf>");
	};
	const estiloItem = (coluna: string) =>
		layout.item.celulas.find((c) => c.coluna === coluna)!.estilo;
	const extras = [
		adapt(estiloItem("A"), '<alignment vertical="center" shrinkToFit="1" wrapText="0"/>'),
		adapt(estiloItem("B"), '<alignment vertical="center" shrinkToFit="1" wrapText="0"/>'),
		adapt(estiloItem("E"), '<alignment horizontal="center" vertical="center" wrapText="0"/>'),
		adapt(
			layout.cabecalho[2]!.celulas.find((c) => c.coluna === "E")!.estilo,
			'<alignment vertical="center" wrapText="1"/>',
		),
	];
	estilos = estilos
		.replace(`<cellXfs count="${count}"`, `<cellXfs count="${count + extras.length}"`)
		.replace("</cellXfs>", extras.join("") + "</cellXfs>");
	let n = 0,
		numero = 0;
	const alturas: number[] = [];
	const linhasItens = new Set<number>();
	const rows: string[] = [],
		merges = [...layout.mesclasCabecalho];
	type Linha = typeof layout.item;
	const texto = (coluna: string, valor: string) => {
		if (n <= 11 && coluna === "E" && valor.includes(":")) {
			const sep = valor.indexOf(":") + 1;
			return `<r><rPr><rFont val="Arial"/><b/><sz val="13"/></rPr><t>${xml(valor.slice(0, sep))}</t></r><r><rPr><rFont val="Arial"/><sz val="13"/></rPr><t xml:space="preserve">${xml(valor.slice(sep))}</t></r>`;
		}
		return `<t xml:space="preserve">${xml(valor)}</t>`;
	};
	// Excel/LibreOffice store row heights on a quarter-point grid. Keep drawing anchors on the same grid.
	const row = (base: Linha, valores: Record<string, string> = {}, altura = base.altura) => {
		altura = Math.round(altura * 4) / 4;
		n++;
		alturas.push(altura);
		rows.push(
			`<row r="${n}" ht="${altura}" customHeight="1">${base.celulas.map((c) => `<c r="${c.coluna}${n}" s="${n <= 11 && c.coluna === "E" && valores.E ? count + 3 : /^\d+\.$/.test(valores.A ?? "") && c.coluna === "A" ? count : /^\d+\.$/.test(valores.A ?? "") && c.coluna === "B" ? count + 1 : /^\d+\.$/.test(valores.A ?? "") && ["E", "F", "G"].includes(c.coluna) ? count + 2 : c.estilo}" t="inlineStr"><is>${texto(c.coluna, valores[c.coluna] ?? c.texto)}</is></c>`).join("")}</row>`,
		);
	};
	const identificacao: Record<number, string> = {
		3: `Endereço: ${id.endereco}`,
		5: `Locador: ${id.locadores}`,
		7: `Locatário: ${id.locatarios}`,
		9: "Vistoriado por: __________________________________________________",
		11: "Data: __________________________________________________________",
	};
	for (const [i, base] of layout.cabecalho.entries()) {
		const text = identificacao[i + 1];
		row(
			base,
			i === 0 ? { B: `Vistoria (${plano.modelo})` } : text ? { E: text } : {},
			text ? Math.max(base.altura, Math.ceil(text.length / 78) * 15.75) : base.altura,
		);
	}
	for (const a of plano.ambientes) {
		// Room bands flow in the same sheet; suite bathroom immediately follows its room.
		row(
			layout.ambiente,
			Object.fromEntries(
				layout.ambiente.celulas.map((c) => [
					c.coluna,
					c.coluna === (casa ? "A" : "B") ? a.nome : "",
				]),
			),
		);
		merges.push(`${casa ? "A" : "B"}${n}:K${n}`);
		row(layout.espaco, Object.fromEntries(layout.espaco.celulas.map((c) => [c.coluna, ""])));
		for (const [itemIndex, item] of a.itens.entries()) {
			numero++;
			row(
				layout.item,
				Object.fromEntries(
					layout.item.celulas.map((c) => [
						c.coluna,
						c.coluna === "A" ? `${numero}.` : c.coluna === "B" ? item : "",
					]),
				),
				Math.max(layout.item.altura, item.split("\n").length * 15.75) * 1.1,
			);
			linhasItens.add(n);
			merges.push(`B${n}:D${n}`, `H${n}:K${n}`);
			if (itemIndex === a.itens.length - 1) continue;
			row(layout.espaco, Object.fromEntries(layout.espaco.celulas.map((c) => [c.coluna, ""])));
			merges.push(`B${n}:D${n}`, `H${n}:K${n}`);
		}
	}
	// Assessment boxes are cell borders, not floating shapes: Calc otherwise accumulates
	// a vertical drawing offset when printing long sheets. Split each assessment column
	// into padding / square / padding, retaining its total width and centered heading.
	const finalCol = (col: string) => {
		const i = col.charCodeAt(0) - 65;
		return String.fromCharCode(65 + (i < 4 ? i : i < 7 ? 4 + (i - 4) * 3 : i + 6));
	};
	const borderId = Number(/<borders count="(\d+)"/.exec(estilos)![1]);
	const boxStyle = count + extras.length;
	const boxBorder =
		"<border>" +
		["left", "right", "top", "bottom"]
			.map((edge) => `<${edge} style="thin"><color rgb="FF333333"/></${edge}>`)
			.join("") +
		"<diagonal/></border>";
	estilos = estilos
		.replace(`<borders count="${borderId}"`, `<borders count="${borderId + 1}"`)
		.replace("</borders>", boxBorder + "</borders>")
		.replace(`<cellXfs count="${boxStyle}"`, `<cellXfs count="${boxStyle + 1}"`)
		.replace(
			"</cellXfs>",
			`<xf numFmtId="0" fontId="0" fillId="0" borderId="${borderId}" xfId="0" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf></cellXfs>`,
		);
	const sheetRows = rows
		.join("")
		.replace(
			/<c r="([A-K])(\d+)"[^>]*>[\s\S]*?<\/c>/g,
			(cell: string, col: string, row: string) => {
				const start = finalCol(col);
				if (!/[EFG]/.test(col)) return cell.replace(`r="${col}${row}"`, `r="${start}${row}"`);
				return [0, 1, 2]
					.map((offset) => {
						const target = String.fromCharCode(start.charCodeAt(0) + offset);
						if (offset === 1 && linhasItens.has(Number(row)))
							return `<c r="${target}${row}" s="${boxStyle}" t="inlineStr"><is><t xml:space="preserve"></t></is></c>`;
						const copy = cell.replace(`r="${col}${row}"`, `r="${target}${row}"`);
						return offset === 0 ? copy : copy.replace(/<is>[\s\S]*?<\/is>/, "<is><t></t></is>");
					})
					.join("");
			},
		);
	const sheetMerges = merges.map((ref) => ref.replace(/[A-K]/g, finalCol));
	sheetMerges.push("E13:G13", "H13:J13", "K13:M13");
	const widths = new Map<number, number>();
	for (const match of layout.colunas.matchAll(
		/<col\b[^>]*min="(\d+)"[^>]*max="(\d+)"[^>]*width="([\d.]+)"[^>]*\/>/g,
	)) {
		for (let c = Number(match[1]); c <= Number(match[2]); c++) widths.set(c, Number(match[3]));
	}
	const colXml: string[] = [];
	const defaultWidth = Number(/defaultColWidth="([\d.]+)"/.exec(layout.formato)![1]);
	const squareWidth = 17.25 / 0.75 / 7;
	for (let c = 1; c <= 11; c++) {
		const start = finalCol(String.fromCharCode(64 + c)).charCodeAt(0) - 64;
		const width = widths.get(c) ?? defaultWidth;
		const sizes =
			c >= 5 && c <= 7
				? [(width + 1 - squareWidth) / 2, squareWidth, (width + 1 - squareWidth) / 2]
				: [width];
		sizes.forEach((size, i) =>
			colXml.push(`<col min="${start + i}" max="${start + i}" width="${size}" customWidth="1"/>`),
		);
	}
	const sheetColumns = `<cols>${colXml.join("")}</cols>`;
	const relationships = "http://schemas.openxmlformats.org/package/2006/relationships";
	const office = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";
	zip.file(
		"xl/worksheets/sheet1.xml",
		head +
			`<worksheet xmlns="${ns}" xmlns:r="${office}"><sheetPr><pageSetUpPr fitToPage="1"/></sheetPr><dimension ref="A1:Q${n}"/><sheetViews><sheetView workbookViewId="0" showGridLines="0"/></sheetViews>${layout.formato}${sheetColumns}<sheetData>${sheetRows}</sheetData><mergeCells count="${sheetMerges.length}">${sheetMerges.map((ref) => `<mergeCell ref="${ref}"/>`).join("")}</mergeCells><printOptions horizontalCentered="1"/>${layout.margens}<pageSetup paperSize="9" orientation="portrait" fitToWidth="1" fitToHeight="0"/><drawing r:id="rId1"/></worksheet>`,
	);
	zip.file(
		"xl/worksheets/_rels/sheet1.xml.rels",
		head +
			`<Relationships xmlns="${relationships}"><Relationship Id="rId1" Type="${office}/drawing" Target="../drawings/drawing1.xml"/></Relationships>`,
	);
	let desenho = await readFile(
		new URL("../../modelos/vistorias/desenho.xml", import.meta.url),
		"utf8",
	);
	const emu = (pontos: number) => Math.round(pontos * 12700);
	const areaLogo = alturas.slice(1, 12).reduce((a, b) => a + b, 0);
	const alturaLogo = Math.min(areaLogo, (172 * 1152) / 2048);
	const larguraLogo = (alturaLogo * 2048) / 1152;
	desenho = desenho
		.replace(
			/<xdr:colOff>0<\/xdr:colOff>/,
			`<xdr:colOff>${emu((172 - larguraLogo) / 2)}</xdr:colOff>`,
		)
		.replace(
			/<xdr:row>0<\/xdr:row><xdr:rowOff>\d+<\/xdr:rowOff>/,
			`<xdr:row>1</xdr:row><xdr:rowOff>${emu((areaLogo - alturaLogo) / 2)}</xdr:rowOff>`,
		)
		.replace(
			/<xdr:ext cx="\d+" cy="\d+"\/>/,
			`<xdr:ext cx="${emu(larguraLogo)}" cy="${emu(alturaLogo)}"/>`,
		);
	zip.file("xl/drawings/drawing1.xml", desenho);
	zip.file(
		"xl/media/image1.png",
		await readFile(new URL("../../modelos/vistorias/logo.png", import.meta.url)),
	);
	zip.file(
		"xl/drawings/_rels/drawing1.xml.rels",
		head +
			`<Relationships xmlns="${relationships}"><Relationship Id="rId1" Type="${office}/image" Target="../media/image1.png"/></Relationships>`,
	);
	zip.file(
		"[Content_Types].xml",
		head +
			`<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Default Extension="png" ContentType="image/png"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/drawings/drawing1.xml" ContentType="application/vnd.openxmlformats-officedocument.drawing+xml"/></Types>`,
	);
	zip.file(
		"_rels/.rels",
		head +
			`<Relationships xmlns="${relationships}"><Relationship Id="rId1" Type="${office}/officeDocument" Target="xl/workbook.xml"/></Relationships>`,
	);
	zip.file(
		"xl/_rels/workbook.xml.rels",
		head +
			`<Relationships xmlns="${relationships}"><Relationship Id="rId1" Type="${office}/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="styles" Type="${office}/styles" Target="styles.xml"/></Relationships>`,
	);
	zip.file(
		"xl/workbook.xml",
		head +
			`<workbook xmlns="${ns}" xmlns:r="${office}"><bookViews><workbookView/></bookViews><sheets><sheet name="Vistoria" sheetId="1" r:id="rId1"/></sheets><definedNames><definedName name="_xlnm.Print_Area" localSheetId="0">'Vistoria'!$A$1:$Q$${n}</definedName><definedName name="_xlnm.Print_Titles" localSheetId="0">'Vistoria'!$13:$13</definedName></definedNames></workbook>`,
	);
	zip.file("xl/styles.xml", estilos);
	return zip.generateAsync({ type: "nodebuffer", compression: "DEFLATE" });
}
