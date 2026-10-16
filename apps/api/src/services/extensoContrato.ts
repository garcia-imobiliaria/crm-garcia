// Valores, datas e prazos por extenso para os contratos. Conversões determinísticas, em centavos
// inteiros, sem arredondamento de ponto flutuante.

const UNIDADES = [
	"zero",
	"um",
	"dois",
	"três",
	"quatro",
	"cinco",
	"seis",
	"sete",
	"oito",
	"nove",
	"dez",
	"onze",
	"doze",
	"treze",
	"catorze",
	"quinze",
	"dezesseis",
	"dezessete",
	"dezoito",
	"dezenove",
];
const DEZENAS = [
	"",
	"",
	"vinte",
	"trinta",
	"quarenta",
	"cinquenta",
	"sessenta",
	"setenta",
	"oitenta",
	"noventa",
];
const CENTENAS = [
	"",
	"cento",
	"duzentos",
	"trezentos",
	"quatrocentos",
	"quinhentos",
	"seiscentos",
	"setecentos",
	"oitocentos",
	"novecentos",
];
const MESES = [
	"janeiro",
	"fevereiro",
	"março",
	"abril",
	"maio",
	"junho",
	"julho",
	"agosto",
	"setembro",
	"outubro",
	"novembro",
	"dezembro",
];
const ESCALAS = [
	["", ""],
	["mil", "mil"],
	["milhão", "milhões"],
	["bilhão", "bilhões"],
] as const;

/**
 * Número de 0 a 999 por extenso.
 *
 * @param n - Número inteiro.
 *
 * @returns O número por extenso.
 */
function pequeno(n: number): string {
	if (n < 20) return UNIDADES[n] ?? "";
	if (n < 100) {
		const resto = n % 10;
		return (DEZENAS[Math.floor(n / 10)] ?? "") + (resto ? ` e ${UNIDADES[resto] ?? ""}` : "");
	}
	if (n === 100) return "cem";
	const resto = n % 100;
	return (CENTENAS[Math.floor(n / 100)] ?? "") + (resto ? ` e ${pequeno(resto)}` : "");
}

/**
 * Inteiro de até 12 dígitos por extenso.
 *
 * @param valor - Número inteiro, como texto, número ou bigint.
 *
 * @returns O número por extenso.
 */
export function inteiro(valor: string | number | bigint): string {
	const s = String(valor);
	if (!/^\d{1,12}$/.test(s)) throw new Error("Número inteiro fora do intervalo suportado.");
	let n = BigInt(s);
	if (n === 0n) return "zero";
	const partes: { grupo: number; texto: string }[] = [];
	for (let i = 0; n > 0n; i++, n /= 1000n) {
		const grupo = Number(n % 1000n);
		if (!grupo) continue;
		const escala = ESCALAS[i] ?? ESCALAS[0];
		partes.unshift({
			grupo,
			texto:
				i === 1 && grupo === 1 ?
					"mil"
				:	pequeno(grupo) + (i ? ` ${grupo === 1 ? escala[0] : escala[1]}` : ""),
		});
	}
	return partes
		.map(
			(p, j) =>
				(j ?
					p.grupo < 100 || p.grupo % 100 === 0 ?
						" e "
					:	" "
				:	"") + p.texto,
		)
		.join("");
}

/**
 * Converte um valor monetário em centavos.
 *
 * @param valor - Valor como `1234.56` (ponto decimal, até dois decimais).
 *
 * @returns Os centavos.
 */
export function centavos(valor: string): bigint {
	if (!/^\d{1,12}(\.\d{1,2})?$/.test(valor)) throw new Error("Valor monetário inválido.");
	const [reais = "0", fracao = ""] = valor.split(".");
	return BigInt(reais) * 100n + BigInt(fracao.padEnd(2, "0"));
}

/**
 * Converte centavos no texto decimal aceito por `centavos`.
 *
 * @param c - Centavos, não negativos.
 *
 * @returns O valor como `1234.56`.
 */
export function decimal(c: bigint): string {
	if (c < 0n) throw new Error("Valor monetário negativo.");
	return `${String(c / 100n)}.${String(c % 100n).padStart(2, "0")}`;
}

/**
 * Valor em reais por extenso.
 *
 * @param valor - Valor como `1234.56`.
 *
 * @returns O valor por extenso, como "mil reais e dez centavos".
 */
export function monetario(valor: string): string {
	const c = centavos(valor),
		r = c / 100n,
		f = c % 100n;
	const reais =
		r ? `${inteiro(r)}${r % 1000000n === 0n ? " de" : ""}${r === 1n ? " real" : " reais"}` : "";
	const fracao = f ? `${inteiro(f)}${f === 1n ? " centavo" : " centavos"}` : "";
	return reais + (reais && fracao ? " e " : "") + fracao || "zero reais";
}

/**
 * Valor com número e extenso, como nos contratos.
 *
 * @param valor - Valor como `1234.56`.
 *
 * @returns Por exemplo "R$ 1.234,56 (mil duzentos e trinta e quatro reais e cinquenta e seis centavos)".
 */
export function dinheiro(valor: string): string {
	const c = centavos(valor);
	const reais = String(c / 100n).replace(/\B(?=(\d{3})+(?!\d))/g, ".");
	return `R$ ${reais},${String(c % 100n).padStart(2, "0")} (${monetario(valor)})`;
}

/**
 * Data ISO validada, à meia-noite UTC.
 *
 * @param iso - Data `AAAA-MM-DD`.
 *
 * @returns A data.
 */
function dataUTC(iso: string): Date {
	const d = new Date(`${iso}T00:00:00Z`);
	if (
		!/^\d{4}-\d{2}-\d{2}$/.test(iso) ||
		!Number.isFinite(d.getTime()) ||
		d.toISOString().slice(0, 10) !== iso
	)
		throw new Error("Data inválida.");
	return d;
}

/**
 * Data com número e extenso.
 *
 * @param iso - Data `AAAA-MM-DD`.
 *
 * @returns Por exemplo "22/05/2025 (vinte e dois de maio de dois mil e vinte e cinco)".
 */
export function data(iso: string): string {
	const d = dataUTC(iso);
	const dia = d.getUTCDate() === 1 ? "primeiro" : inteiro(d.getUTCDate());
	return `${iso.split("-").reverse().join("/")} (${dia} de ${MESES[d.getUTCMonth()] ?? ""} de ${inteiro(d.getUTCFullYear())})`;
}

/**
 * Quantidade com número, extenso e unidade.
 *
 * @param n - Quantidade inteira.
 * @param singular - Unidade no singular.
 * @param plural - Unidade no plural.
 *
 * @returns Por exemplo "30 (trinta) dias".
 */
export function quantidade(n: number | string, singular: string, plural: string): string {
	return `${String(n)} (${inteiro(n)}) ${Number(n) === 1 ? singular : plural}`;
}

/**
 * Prazo entre duas datas em meses completos de calendário e dias restantes. O aniversário mensal
 * é ajustado ao último dia do mês (31/01 a 28/02 é um mês).
 *
 * @param inicio - Data inicial `AAAA-MM-DD`.
 * @param fim - Data final `AAAA-MM-DD`, posterior à inicial.
 *
 * @returns Meses, dias e o texto por extenso.
 */
export function prazo(inicio: string, fim: string): { meses: number; dias: number; texto: string } {
	const a = dataUTC(inicio),
		b = dataUTC(fim);
	if (b <= a) throw new Error("O término deve ser posterior ao início.");
	const aniversario = (n: number) => {
		const d = new Date(Date.UTC(a.getUTCFullYear(), a.getUTCMonth() + n, 1));
		const ultimo = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate();
		d.setUTCDate(Math.min(a.getUTCDate(), ultimo));
		return d;
	};
	let meses = (b.getUTCFullYear() - a.getUTCFullYear()) * 12 + b.getUTCMonth() - a.getUTCMonth();
	if (aniversario(meses) > b) meses--;
	const dias = Math.round((b.getTime() - aniversario(meses).getTime()) / 86400000);
	const texto = [
		meses ? quantidade(meses, "mês", "meses") : "",
		dias ? quantidade(dias, "dia", "dias") : "",
	]
		.filter(Boolean)
		.join(" e ");
	return { meses, dias, texto };
}

/**
 * Acrescenta o extenso aos valores marcados com R$ num texto livre que ainda não o têm. Contas,
 * CPF e percentuais não são tratados como dinheiro.
 *
 * @param texto - Texto livre, como a divisão do sinal.
 *
 * @returns O texto com os valores por extenso.
 */
export function valoresNoTexto(texto: string): string {
	return texto.replace(
		/R\$\s*((?:\d{1,3}(?:\.\d{3})+|\d+)(?:,\d{2})?)(?![\d.,])/g,
		(todo: string, n: string, posicao: number, s: string) =>
			/^\s*\(/.test(s.slice(posicao + todo.length)) ? todo : (
				dinheiro(n.replaceAll(".", "").replace(",", "."))
			),
	);
}
