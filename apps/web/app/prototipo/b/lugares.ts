/** Parada da costa, de norte a sul, com a posição no desenho (0 a 1000). */
export interface Lugar {
	nome: string;
	alt: number;
	costa: number;
}

export const PRAIAS: Lugar[] = [
	{ nome: "Areia Dourada", alt: 70, costa: 250 },
	{ nome: "Camboinha", alt: 180, costa: 262 },
	{ nome: "Ponta de Campina", alt: 300, costa: 236 },
	{ nome: "Intermares", alt: 400, costa: 212 },
	{ nome: "Jardim Oceania", alt: 510, costa: 238 },
	{ nome: "Manaíra", alt: 620, costa: 246 },
	{ nome: "Tambaú", alt: 715, costa: 286 },
	{ nome: "Cabo Branco", alt: 825, costa: 300 },
	{ nome: "Altiplano", alt: 930, costa: 372 },
];

/** Bairros longe da praia, listados à parte. */
export const PARA_DENTRO = ["Brisamar", "Miramar", "Torre"];

/** Linha da costa que passa pelas praias, do alto ao pé do desenho. */
export const linhaDaCosta = () => {
	const pontos = [
		{ alt: -20, costa: 236 },
		...PRAIAS.map(({ alt, costa }) => ({ alt, costa })),
		{ alt: 1020, costa: 420 },
	];
	return pontos.slice(1).reduce(
		(caminho, ponto, posicao) => {
			const anterior = pontos[posicao];
			const meio = (anterior.alt + ponto.alt) / 2;
			return `${caminho} C ${String(anterior.costa)} ${String(meio)}, ${String(ponto.costa)} ${String(meio)}, ${String(ponto.costa)} ${String(ponto.alt)}`;
		},
		`M ${String(pontos[0].costa)} ${String(pontos[0].alt)}`,
	);
};
