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
 * @param numero - Número inteiro.
 *
 * @returns O número por extenso.
 */
function pequeno(numero: number): string {
	if (numero < 20) return UNIDADES[numero] ?? "";
	if (numero < 100) {
		const resto = numero % 10;
		return (DEZENAS[Math.floor(numero / 10)] ?? "") + (resto ? ` e ${UNIDADES[resto] ?? ""}` : "");
	}
	if (numero === 100) return "cem";
	const resto = numero % 100;
	return (CENTENAS[Math.floor(numero / 100)] ?? "") + (resto ? ` e ${pequeno(resto)}` : "");
}

/**
 * Inteiro de até 12 dígitos por extenso.
 *
 * @param valor - Número inteiro, como texto, número ou bigint.
 *
 * @returns O número por extenso.
 */
export function inteiro(valor: string | number | bigint): string {
	const digitos = String(valor);
	if (!/^\d{1,12}$/.test(digitos)) throw new Error("Número inteiro fora do intervalo suportado.");
	if (BigInt(digitos) === 0n) return "zero";
	// Grupos de três dígitos, do menos significativo (unidades, milhares, milhões, bilhões).
	const grupos: number[] = [];
	for (let restante = BigInt(digitos); restante > 0n; restante /= 1000n)
		grupos.push(Number(restante % 1000n));
	const partes = grupos
		.flatMap((grupo, ordem) => {
			if (!grupo) return [];
			const escala = ESCALAS[ordem] ?? ESCALAS[0];
			const texto =
				ordem === 1 && grupo === 1 ?
					"mil"
				:	pequeno(grupo) + (ordem ? ` ${grupo === 1 ? escala[0] : escala[1]}` : "");
			return [{ grupo, texto }];
		})
		.reverse();
	return partes
		.map(
			(parte, posicao) =>
				(posicao > 0 ?
					parte.grupo < 100 || parte.grupo % 100 === 0 ?
						" e "
					:	" "
				:	"") + parte.texto,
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
 * @param valorCentavos - Centavos, não negativos.
 *
 * @returns O valor como `1234.56`.
 */
export function decimal(valorCentavos: bigint): string {
	if (valorCentavos < 0n) throw new Error("Valor monetário negativo.");
	return `${String(valorCentavos / 100n)}.${String(valorCentavos % 100n).padStart(2, "0")}`;
}

/**
 * Valor em reais por extenso.
 *
 * @param valor - Valor como `1234.56`.
 *
 * @returns O valor por extenso, como "mil reais e dez centavos".
 */
export function monetario(valor: string): string {
	const total = centavos(valor),
		parteReais = total / 100n,
		parteCentavos = total % 100n;
	const reais =
		parteReais ?
			`${inteiro(parteReais)}${parteReais % 1000000n === 0n ? " de" : ""}${parteReais === 1n ? " real" : " reais"}`
		:	"";
	const fracao =
		parteCentavos ?
			`${inteiro(parteCentavos)}${parteCentavos === 1n ? " centavo" : " centavos"}`
		:	"";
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
	const total = centavos(valor);
	const reais = String(total / 100n).replaceAll(/\B(?=(\d{3})+(?!\d))/g, ".");
	return `R$ ${reais},${String(total % 100n).padStart(2, "0")} (${monetario(valor)})`;
}

/**
 * Data ISO validada, à meia-noite UTC.
 *
 * @param iso - Data `AAAA-MM-DD`.
 *
 * @returns A data.
 */
function dataUTC(iso: string): Date {
	const instante = new Date(`${iso}T00:00:00Z`);
	if (
		!/^\d{4}-\d{2}-\d{2}$/.test(iso) ||
		!Number.isFinite(instante.getTime()) ||
		instante.toISOString().slice(0, 10) !== iso
	)
		throw new Error("Data inválida.");
	return instante;
}

/**
 * Data com número e extenso.
 *
 * @param iso - Data `AAAA-MM-DD`.
 *
 * @returns Por exemplo "22/05/2025 (vinte e dois de maio de dois mil e vinte e cinco)".
 */
export function data(iso: string): string {
	const instante = dataUTC(iso);
	const dia = instante.getUTCDate() === 1 ? "primeiro" : inteiro(instante.getUTCDate());
	return `${iso.split("-").reverse().join("/")} (${dia} de ${MESES[instante.getUTCMonth()] ?? ""} de ${inteiro(instante.getUTCFullYear())})`;
}

/**
 * Data por extenso do local e data das assinaturas.
 *
 * @param iso - Data `AAAA-MM-DD`.
 *
 * @returns Por exemplo "22 de maio de 2025".
 */
export function dataLonga(iso: string): string {
	return new Intl.DateTimeFormat("pt-BR", {
		day: "numeric",
		month: "long",
		year: "numeric",
		timeZone: "UTC",
	}).format(dataUTC(iso));
}

/**
 * Quantidade com número, extenso e unidade.
 *
 * @param valor - Quantidade inteira.
 * @param singular - Unidade no singular.
 * @param plural - Unidade no plural.
 *
 * @returns Por exemplo "30 (trinta) dias".
 */
export function quantidade(valor: number | string, singular: string, plural: string): string {
	return `${String(valor)} (${inteiro(valor)}) ${Number(valor) === 1 ? singular : plural}`;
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
	const comeco = dataUTC(inicio),
		termino = dataUTC(fim);
	if (termino <= comeco) throw new Error("O término deve ser posterior ao início.");
	const aniversario = (mesesDecorridos: number) => {
		const aniversarioMes = new Date(
			Date.UTC(comeco.getUTCFullYear(), comeco.getUTCMonth() + mesesDecorridos, 1),
		);
		const ultimo = new Date(
			Date.UTC(aniversarioMes.getUTCFullYear(), aniversarioMes.getUTCMonth() + 1, 0),
		).getUTCDate();
		aniversarioMes.setUTCDate(Math.min(comeco.getUTCDate(), ultimo));
		return aniversarioMes;
	};
	let meses =
		(termino.getUTCFullYear() - comeco.getUTCFullYear()) * 12 +
		termino.getUTCMonth() -
		comeco.getUTCMonth();
	if (aniversario(meses) > termino) meses--;
	const dias = Math.round((termino.getTime() - aniversario(meses).getTime()) / 86400000);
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
	return texto.replaceAll(
		/R\$\s*((?:\d{1,3}(?:\.\d{3})+|\d+)(?:,\d{2})?)(?![\d.,])/g,
		(todo: string, numero: string, posicao: number, textoCompleto: string) =>
			/^\s*\(/.test(textoCompleto.slice(posicao + todo.length)) ? todo : (
				dinheiro(numero.replaceAll(".", "").replace(",", "."))
			),
	);
}
