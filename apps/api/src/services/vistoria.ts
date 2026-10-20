import JSZip from "jszip";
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
		apartamento = tipo.includes("apartamento"),
		loja = tipo === "loja" || tipo.replaceAll("_", " ") === "ponto comercial";
	if (!casa && !apartamento && !loja)
		throw new ErroContrato(
			"Ainda não há modelo de vistoria para este tipo de imóvel. Use casa, apartamento ou loja.",
			422,
		);
	const comercial = loja || uso.includes("comercial"),
		modelo = loja
			? "Loja comercial"
			: casa && comercial
				? "Casa comercial"
				: `${casa ? "Casa" : "Apartamento"} ${p.mobiliado ? "" : "não "}mobiliad${casa ? "a" : "o"}`;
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
	const features = p.caracteristicas.filter((f) => f.categoria !== "condominio");
	const aliases: Record<string, string[]> = {
		salas: ["sala_estar", "sala_tv", "sala_tv_integrada"],
		cozinhas: ["cozinha", "cozinha_integrada_area_servico"],
		varandas: ["varanda", "varanda_gourmet"],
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
	const ambientes: AmbienteVistoria[] = [],
		usados = new Set<string>();
	const add = (nome: string, itens: readonly string[], grupo = nome) =>
		ambientes.push({ nome, grupo, itens: [...itens, "", "", ""] });
	const basic = bases.Sala!.slice(0, 10);
	const repetir = (count: number, nome: string, itens: readonly string[]) => {
		for (let i = 1; i <= count; i++) add(`${nome} ${i}`, itens);
	};
	if (casa) add("Fachada", bases.Fachada!);
	if (loja)
		add("Fachada e acesso da loja", [
			"Vitrine e vidros",
			"Porta/fechadura",
			"Portão de enrolar",
			"Calçada e acesso",
			"Pontos de luz",
			"Pintura",
		]);
	repetir(quantidade("salas"), comercial ? "Sala comercial" : "Sala", basic);
	repetir(quantidade("cozinhas"), comercial ? "Copa/cozinha" : "Cozinha", bases.Cozinha!);
	repetir(quantidade("areas_servico"), "Área de serviço", bases["Área de Serviço"]!);
	repetir(quantidade("varandas"), "Varanda/terraço", bases.Varanda ?? basic);
	repetir(quantidade("quintais"), "Quintal", referencias.casa_nao_mobiliado["Quintal Frente"]);
	repetir(quantidade("dependencias"), "Dependência", basic);
	repetir(quartos - suites, comercial ? "Cômodo" : "Quarto", bases.Quarto!);
	for (let i = 1; i <= suites; i++) {
		add(`Suíte ${i} — quarto`, bases.Quarto!, `Suíte ${i}`);
		add(`Suíte ${i} — banheiro`, bases.Banheiro!, `Suíte ${i}`);
	}
	repetir(banheiros - suites - lavabos, "Banheiro social", bases.Banheiro!);
	repetir(lavabos, "Lavabo", bases.Lavabo!);
	repetir(qtd(p.vagas_garagem), "Vaga de garagem", [
		"Piso e demarcação",
		"Pintura",
		"Iluminação",
		"Acesso",
		"Portão/controle",
	]);
	const padroes: Record<string, string> = {
		salas: comercial ? "Sala comercial" : "Sala",
		cozinhas: comercial ? "Copa/cozinha" : "Cozinha",
		varandas: "Varanda/terraço",
		areas_servico: "Área de serviço",
		dependencias: "Dependência",
		quintais: "Quintal",
		lavabos: "Lavabo",
	};
	for (const [campo, codigos] of Object.entries(aliases)) {
		const marcados = features.filter((f) => codigos.includes(f.codigo));
		if (quantidade(campo) === 0 && marcados.length)
			throw new ErroContrato(`Revise ${campo}: há ambiente selecionado com quantidade zero.`, 422);
		const ambiente = ambientes.find((a) => a.nome === `${padroes[campo]} 1`);
		for (const f of marcados) {
			usados.add(f.codigo);
			if (ambiente) ambiente.itens.splice(-3, 0, `Característica: ${f.nome}`);
		}
	}
	for (const [codigo, total] of [
		["quarto", quartos],
		["suite_master", suites],
	] as const) {
		if (!features.some((f) => f.codigo === codigo)) continue;
		if (!total)
			throw new ErroContrato(
				`Informe a quantidade de ${codigo === "quarto" ? "quartos" : "suítes"} em Adicionar características.`,
				422,
			);
		usados.add(codigo);
	}

	for (const f of features.filter(
		(f) => !usados.has(f.codigo) && /ambientes/i.test(f.grupo ?? ""),
	)) {
		add(f.nome, basic);
		usados.add(f.codigo);
	}
	const itens = features.filter((f) => !usados.has(f.codigo)).map((f) => f.nome);
	if (itens.length) add("Equipamentos e características cadastrados", [...new Set(itens)]);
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
	const zip = new JSZip(),
		groups = new Map<string, AmbienteVistoria[]>();
	for (const a of plano.ambientes) groups.set(a.grupo, [...(groups.get(a.grupo) ?? []), a]);
	let sheets = "",
		rels = "",
		types = "",
		defined = "",
		idx = 0;
	for (const [nome, ambientes] of groups) {
		idx++;
		const sheetName = `${idx} ${nome}`.replace(/[\\/?*[\]:]/g, " ").slice(0, 31);
		sheets += `<sheet name="${xml(sheetName)}" sheetId="${idx}" r:id="rId${idx}"/>`;
		rels += `<Relationship Id="rId${idx}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${idx}.xml"/>`;
		types += `<Override PartName="/xl/worksheets/sheet${idx}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`;
		let n = 0,
			rows = "",
			merges = "";
		const row = (texts: string[], style = 1, height = 21) => {
			n++;
			rows +=
				`<row r="${n}" ht="${height}" customHeight="1">` +
				texts
					.map(
						(t, i) =>
							`<c r="${String.fromCharCode(65 + i)}${n}" s="${style}" t="inlineStr"><is><t xml:space="preserve">${xml(t)}</t></is></c>`,
					)
					.join("") +
				"</row>";
		};
		const full = (text: string, style: number, height: number) => {
			row([text, "", "", "", "", ""], style, height);
			merges += `<mergeCell ref="A${n}:F${n}"/>`;
		};
		full(`GARCIA · Vistoria — ${plano.modelo}`, 2, 28);
		full(`Endereço: ${id.endereco}`, 0, 32);
		full(`Locador(es): ${id.locadores}`, 0, 30);
		full(`Locatário(s): ${id.locatarios}`, 0, 30);
		full("Vistoriado por: __________________________   Data: ____/____/________", 0, 25);
		row(["Nº", "Item vistoriado", "Excelente", "Bom", "Ruim", "Observação"], 2, 24);
		for (const a of ambientes) {
			full(a.nome, 3, 24);
			a.itens.forEach((item, i) => row([String(i + 1), item, "", "", "", ""]));
		}
		defined += `<definedName name="_xlnm.Print_Area" localSheetId="${idx - 1}">'${xml(sheetName.replaceAll("'", "''"))}'!$A$1:$F$${n}</definedName>`;
		zip.file(
			`xl/worksheets/sheet${idx}.xml`,
			head +
				`<worksheet xmlns="${ns}"><sheetPr><pageSetUpPr fitToPage="1"/></sheetPr><dimension ref="A1:F${n}"/><sheetViews><sheetView workbookViewId="0" showGridLines="0"><pane ySplit="6" topLeftCell="A7" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><cols><col min="1" max="1" width="4" customWidth="1"/><col min="2" max="2" width="33" customWidth="1"/><col min="3" max="3" width="11" customWidth="1"/><col min="4" max="5" width="7" customWidth="1"/><col min="6" max="6" width="39" customWidth="1"/></cols><sheetData>${rows}</sheetData><mergeCells>${merges}</mergeCells><printOptions horizontalCentered="1"/><pageMargins left="0.25" right="0.25" top="0.35" bottom="0.35" header="0.1" footer="0.15"/><pageSetup paperSize="9" orientation="portrait" fitToWidth="1" fitToHeight="1"/><headerFooter><oddFooter>&amp;C${xml(nome)} · &amp;P / &amp;N</oddFooter></headerFooter></worksheet>`,
		);
	}
	zip.file(
		"[Content_Types].xml",
		head +
			`<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>${types}</Types>`,
	);
	zip.file(
		"_rels/.rels",
		head +
			'<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>',
	);
	zip.file(
		"xl/_rels/workbook.xml.rels",
		head +
			`<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${rels}<Relationship Id="styles" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`,
	);
	zip.file(
		"xl/workbook.xml",
		head +
			`<workbook xmlns="${ns}" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><bookViews><workbookView/></bookViews><sheets>${sheets}</sheets><definedNames>${defined}</definedNames></workbook>`,
	);
	zip.file(
		"xl/styles.xml",
		head +
			`<styleSheet xmlns="${ns}"><fonts count="2"><font><sz val="12"/><name val="Arial"/></font><font><b/><sz val="12"/><name val="Arial"/></font></fonts><fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FFE7E7E7"/><bgColor indexed="64"/></patternFill></fill></fills><borders count="2"><border/><border><left style="thin"><color rgb="FFAAAAAA"/></left><right style="thin"><color rgb="FFAAAAAA"/></right><top style="thin"><color rgb="FFAAAAAA"/></top><bottom style="thin"><color rgb="FFAAAAAA"/></bottom></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="4"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0" applyAlignment="1"><alignment vertical="center" wrapText="1"/></xf><xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyAlignment="1"><alignment vertical="center" wrapText="1"/></xf><xf numFmtId="0" fontId="1" fillId="2" borderId="1" xfId="0" applyAlignment="1"><alignment vertical="center" horizontal="center" wrapText="1"/></xf><xf numFmtId="0" fontId="1" fillId="2" borderId="1" xfId="0" applyAlignment="1"><alignment vertical="center" wrapText="1"/></xf></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`,
	);
	return zip.generateAsync({ type: "nodebuffer", compression: "DEFLATE" });
}
