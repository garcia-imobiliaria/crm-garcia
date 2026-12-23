/** What the page showed at one moment while it loaded. */
export interface QuadroVisual {
	/** Milliseconds since the recording started. */
	tempo: number;

	/** Visible content (tag and text) and the share of the screen it takes, from 0 to 1. */
	itens: Record<string, number>;

	/** Share of the screen covered by a light background, from 0 to 1. */
	claro: number;
}

/** A layout shift reported by the browser. */
export interface DeslocamentoVisual {
	/** The browser's score; the sum over a load is its CLS. */
	valor: number;

	/** The element that moved most. */
	elemento: string;
}

/** Everything recorded while one page loaded. */
export interface GravacaoVisual {
	quadros: QuadroVisual[];
	deslocamentos: DeslocamentoVisual[];
}

/** The three rules a loading page must follow. */
export type RegraVisual = "sumiu-e-voltou" | "pulou" | "clarao";

/** A broken rule and what broke it, for the test's message. */
export interface DefeitoVisual {
	regra: RegraVisual;
	detalhe: string;
}

/** A known defect that is waiting for its issue to be solved. */
export interface ExcecaoVisual {
	/** Page, width and theme, as the spec names them (`/contatos 1280 escuro`). */
	onde: string;
	regra: RegraVisual;

	/** GitHub issue that will solve it. */
	issue: number;
}

/** Share of the screen that must flicker for a person to notice. */
const AREA_MINIMA = 0.02;

/** Largest layout shift of a load that browsers rate as good. */
const DESLOCAMENTO_MAXIMO = 0.1;

/** Share of a dark screen that may be light: a button or a badge, not a panel. */
const CLARO_MAXIMO = 0.1;

/** Items named in a message. */
const ITENS_NA_MENSAGEM = 3;

/**
 * Content that was on screen, left and came back.
 *
 * @param quadros - What the page showed, in order.
 *
 * @returns The defect, or `undefined` when what returned is too small to notice.
 */
function sumiuEVoltou(quadros: QuadroVisual[]): DefeitoVisual | undefined {
	const saida = new Map<string, number>();
	const voltaram = new Map<string, { area: number; ausencia: number }>();
	let anteriores = new Set<string>();
	for (const { tempo, itens } of quadros) {
		const atuais = new Set(Object.keys(itens));
		for (const item of anteriores) if (!atuais.has(item)) saida.set(item, tempo);
		for (const item of atuais) {
			const saiuEm = saida.get(item);
			if (saiuEm === undefined || anteriores.has(item)) continue;
			voltaram.set(item, { area: itens[item] ?? 0, ausencia: tempo - saiuEm });
		}
		anteriores = atuais;
	}
	const area = [...voltaram.values()].reduce((soma, item) => soma + item.area, 0);
	if (area < AREA_MINIMA) return undefined;
	const ausencia = Math.max(...[...voltaram.values()].map((item) => item.ausencia));
	const nomes = [...voltaram.keys()].slice(0, ITENS_NA_MENSAGEM).join("; ");
	return {
		regra: "sumiu-e-voltou",
		detalhe: `${String(voltaram.size)} itens sumiram por até ${ausencia.toFixed(0)} ms: ${nomes}`,
	};
}

/**
 * Checks a recorded load against the three rules: content does not vanish and come back, the
 * layout does not jump, and a dark page never shows a large light area.
 *
 * @param gravacao - What the page showed while loading.
 * @param temaEscuro - Whether the page was in the dark theme.
 *
 * @returns One entry per broken rule.
 */
export function defeitosDoCarregamento(
	gravacao: GravacaoVisual,
	temaEscuro: boolean,
): DefeitoVisual[] {
	const defeitos: DefeitoVisual[] = [];
	const piscada = sumiuEVoltou(gravacao.quadros);
	if (piscada) defeitos.push(piscada);

	const total = gravacao.deslocamentos.reduce((soma, { valor }) => soma + valor, 0);
	const maior = gravacao.deslocamentos
		.toSorted((primeiro, segundo) => segundo.valor - primeiro.valor)
		.at(0);
	if (maior !== undefined && total >= DESLOCAMENTO_MAXIMO)
		defeitos.push({
			regra: "pulou",
			detalhe: `deslocamento de ${total.toFixed(2)}, o maior em ${maior.elemento}`,
		});

	const claro = Math.max(0, ...gravacao.quadros.map((quadro) => quadro.claro));
	if (temaEscuro && claro >= CLARO_MAXIMO)
		defeitos.push({
			regra: "clarao",
			detalhe: `até ${(claro * 100).toFixed(0)}% da tela com fundo claro`,
		});
	return defeitos;
}

/**
 * Compares the defects of a page with the known ones, both ways: a new defect fails the check,
 * and so does a known one that no longer happens, so the list cannot go stale.
 *
 * @param onde - Page, width and theme that were checked.
 * @param defeitos - Defects found there.
 * @param excecoes - All the known defects.
 *
 * @returns The defects not listed and the listed ones that did not happen.
 */
export function diferencaDasExcecoes(
	onde: string,
	defeitos: DefeitoVisual[],
	excecoes: readonly ExcecaoVisual[],
): { novos: DefeitoVisual[]; vencidas: ExcecaoVisual[] } {
	const daqui = excecoes.filter((excecao) => excecao.onde === onde);
	return {
		novos: defeitos.filter(({ regra }) => !daqui.some((excecao) => excecao.regra === regra)),
		vencidas: daqui.filter(({ regra }) => !defeitos.some((defeito) => defeito.regra === regra)),
	};
}
