// Concordância dos papéis e assinaturas dos contratos. Nunca infere o tratamento pelo nome nem
// atribui papel contratual ao cônjuge.
import { documento } from "./qualificacaoContrato";

import type { AgreementParty } from "@crm/shared";

/** Papéis contratuais com as formas masculina e feminina no singular. */
const PAPEIS = {
	locador: ["locador", "locadora"],
	locatario: ["locatário", "locatária"],
	vendedor: ["vendedor", "vendedora"],
	comprador: ["comprador", "compradora"],
	fiador: ["fiador", "fiadora"],
} as const;

/** Papel contratual de um grupo de participantes. */
export type Papel = keyof typeof PAPEIS;

/** Participante com o necessário para a concordância. */
type Participante = Pick<AgreementParty, "nome" | "tratamento">;

/** Formas do papel e das palavras que o acompanham, conforme gênero e número do grupo. */
export interface Concordancia {
	termo: string;
	artigo: string;
	de: string;
	a: string;
}

/** Quem assina: nome, papel e documento. */
export interface Assinante {
	nome: string;
	papel: string;
	documento: string;
}

/**
 * Garante nome e tratamento gramatical informados.
 *
 * @param pessoa - Participante.
 */
function validarPessoa(pessoa: Participante) {
	if (!pessoa.nome.trim() || pessoa.nome.length > 160 || !pessoa.tratamento)
		throw new Error("Informe nome e tratamento gramatical de cada participante.");
}

/**
 * Forma do papel para o grupo: feminino só quando todos são tratados no feminino, plural com mais
 * de um.
 *
 * @param papel - Papel contratual.
 * @param participantes - Participantes no papel.
 *
 * @returns O termo e as palavras concordadas ("o locador", "às locatárias").
 */
export function concordancia(papel: Papel, participantes: readonly Participante[]): Concordancia {
	if (!participantes.length) throw new Error("Informe papel e participantes.");
	participantes.forEach(validarPessoa);
	const feminino = participantes.every((pessoa) => pessoa.tratamento === "feminino"),
		plural = participantes.length > 1,
		sufixoPlural = plural ? "s" : "";
	const termo =
		PAPEIS[papel][feminino ? 1 : 0] +
		(plural ?
			papel !== "locatario" && !feminino ?
				"es"
			:	"s"
		:	"");
	return {
		termo,
		artigo: (feminino ? "a" : "o") + sufixoPlural,
		de: (feminino ? "da" : "do") + sufixoPlural,
		a:
			feminino ?
				plural ? "às"
				:	"à"
			: plural ? "aos"
			: "ao",
	};
}

/**
 * Assinaturas de um papel: cada participante com o cônjuge ao lado.
 *
 * @param papel - Papel contratual.
 * @param participantes - Participantes no papel.
 *
 * @returns Uma linha por participante, com um ou dois assinantes.
 */
export function assinaturas(papel: Papel, participantes: readonly AgreementParty[]): Assinante[][] {
	concordancia(papel, participantes);
	return participantes.map((pessoa) => {
		const termo = concordancia(papel, [pessoa]).termo;
		const titular = {
			nome: pessoa.nome.trim(),
			papel: termo.charAt(0).toLocaleUpperCase("pt-BR") + termo.slice(1),
			documento: documento(pessoa),
		};
		if (!pessoa.conjuge) return [titular];
		validarPessoa(pessoa.conjuge);
		return [
			titular,
			{ nome: pessoa.conjuge.nome.trim(), papel: "Cônjuge", documento: documento(pessoa.conjuge) },
		];
	});
}
