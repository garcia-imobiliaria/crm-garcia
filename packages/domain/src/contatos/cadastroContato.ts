import {
	ADMINISTRATION_PAYMENTS,
	chaveTelefone,
	CONTACT_ADDRESS_FIELDS,
	CONTACT_BANK_FIELDS,
	CONTACT_FIELD_MAX,
	CONTACT_PHONES_MAX,
	CONTACT_QUALIFICATION_FIELDS,
	CONTACT_QUALIFICATION_MAX,
	CONTACT_SEXES,
	telefoneValido,
} from "@crm/shared";

/** Formato de um id gerado pelo banco ou pelo formulário. */
export const UUID = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

/** Telefone gravado: número internacional só com dígitos após `+`, e o DDI escolhido. */
interface Telefone {
	numero: string;
	ddi?: string;
}

/** Colunas do cadastro completo, prontas para gravar. */
export interface ExtrasContato {
	sexo?: string | null;
	nacionalidade?: string | null;
	estado_civil?: string | null;
	profissao?: string | null;
	orgao_expedidor?: string | null;
	endereco?: Record<string, string>;
	dados_bancarios?: Record<string, string>;
	telefones?: Telefone[];
	telefone?: string | null;
	privado?: boolean;
	acesso_usuarios?: string[];
	bloqueados?: string[];
}

/** Resultado da validação: colunas a gravar, ou a mensagem do erro. */
export type ValidacaoExtras = { ok: true; dados: ExtrasContato } | { ok: false; mensagem: string };

/** Colunas que só a gestão e o criador do contato alteram. */
export const CAMPOS_RESTRITOS = [
	"privado",
	"acesso_usuarios",
	"bloqueados",
	"dados_bancarios",
] as const;

/**
 * Sexo aceito pelo cadastro.
 *
 * @param valor - Valor recebido.
 *
 * @returns Verdadeiro para um dos valores de `CONTACT_SEXES`.
 */
function ehSexo(valor: unknown): valor is (typeof CONTACT_SEXES)[number] {
	return CONTACT_SEXES.some((sexo) => sexo === valor);
}

/**
 * Objeto simples (não nulo, não lista).
 *
 * @param valor - Valor recebido.
 *
 * @returns Verdadeiro para objetos simples.
 */
function objeto(valor: unknown): valor is Record<string, unknown> {
	return typeof valor === "object" && valor !== null && !Array.isArray(valor);
}

/**
 * Valida endereço ou dados bancários: só os campos conhecidos, texto de até 180 caracteres.
 *
 * @param nome - Nome do grupo, para a mensagem de erro.
 * @param valor - Objeto recebido.
 * @param campos - Campos aceitos.
 *
 * @returns Os campos preenchidos, aparados, ou a mensagem do erro.
 */
function grupo(
	nome: string,
	valor: unknown,
	campos: readonly string[],
): { ok: true; dados: Record<string, string> } | { ok: false; mensagem: string } {
	if (!objeto(valor)) return { ok: false, mensagem: `Dados inválidos: ${nome}` };
	const dados: Record<string, string> = {};
	for (const campo of campos) {
		const conteudo = valor[campo];
		if (conteudo == null) continue;
		if (typeof conteudo !== "string" || conteudo.length > CONTACT_FIELD_MAX)
			return { ok: false, mensagem: `Campo inválido: ${campo}` };
		dados[campo] = conteudo.trim();
	}
	return { ok: true, dados };
}

/**
 * Normaliza os telefones: sem `+`, o número é brasileiro (DDI 55); brasileiros têm DDD e 8 ou 9
 * dígitos; o DDI informado precisa iniciar o número.
 *
 * Um número gravado que já não passaria continua como está quando é reenviado, para o contato
 * antigo seguir editável.
 *
 * @param valor - Lista recebida.
 * @param gravados - Telefones que o contato já tem.
 *
 * @returns Os telefones em formato internacional, ou a mensagem do erro.
 */
function telefones(
	valor: unknown,
	gravados: readonly Telefone[],
): { ok: true; dados: Telefone[] } | { ok: false; mensagem: string } {
	if (!Array.isArray(valor) || valor.length > CONTACT_PHONES_MAX)
		return { ok: false, mensagem: `Informe até ${String(CONTACT_PHONES_MAX)} telefones.` };
	const lista: unknown[] = valor;
	const dados: Telefone[] = [];
	for (const telefone of lista) {
		const antigo =
			objeto(telefone) && typeof telefone.numero === "string" ?
				gravados.find(
					(gravado) =>
						!telefoneValido(gravado.numero) &&
						chaveTelefone(gravado.numero) === chaveTelefone(String(telefone.numero)),
				)
			:	undefined;
		if (antigo) {
			dados.push(antigo);
			continue;
		}
		if (
			!objeto(telefone) ||
			typeof telefone.numero !== "string" ||
			!/^\+?[0-9() .-]{8,25}$/.test(telefone.numero)
		)
			return { ok: false, mensagem: "Telefone inválido." };
		let numero = telefone.numero.replaceAll(/\D/g, "");
		if (!telefone.numero.startsWith("+")) numero = `55${numero}`;
		if (
			(numero.startsWith("55") && ![12, 13].includes(numero.length)) ||
			numero.length < 8 ||
			numero.length > 15
		)
			return { ok: false, mensagem: "Revise o DDI, DDD e número do telefone." };
		const ddi = telefone.ddi;
		if (
			ddi !== undefined &&
			(typeof ddi !== "string" || !/^[1-9][0-9]{0,2}$/.test(ddi) || !numero.startsWith(ddi))
		)
			return { ok: false, mensagem: "Código do país inválido." };
		dados.push({ numero: `+${numero}`, ...(ddi ? { ddi } : {}) });
	}
	if (new Set(dados.map((telefone) => telefone.numero)).size !== dados.length)
		return { ok: false, mensagem: "Telefone repetido neste contato." };
	return { ok: true, dados };
}

/**
 * Valida os campos do cadastro completo de um contato. Campos ausentes não são alterados;
 * a lista de telefones também define o telefone principal (o primeiro).
 *
 * @param corpo - Corpo da requisição.
 * @param gravados - Telefones que o contato já tem.
 *
 * @returns As colunas a gravar, ou a mensagem do erro.
 */
export function validarExtras(
	corpo: Record<string, unknown>,
	gravados: readonly Telefone[] = [],
): ValidacaoExtras {
	const extras: ExtrasContato = {};
	if (corpo.sexo !== undefined) {
		const sexo = corpo.sexo;
		if (sexo !== null && !ehSexo(sexo)) return { ok: false, mensagem: "Sexo inválido." };
		extras.sexo = sexo;
	}
	for (const campo of CONTACT_QUALIFICATION_FIELDS) {
		const valor = corpo[campo];
		if (valor === undefined) continue;
		if (valor !== null && (typeof valor !== "string" || valor.length > CONTACT_QUALIFICATION_MAX))
			return { ok: false, mensagem: `Campo inválido: ${campo}` };
		extras[campo] = valor?.trim() || null;
	}
	for (const [campo, campos] of [
		["endereco", CONTACT_ADDRESS_FIELDS],
		["dados_bancarios", CONTACT_BANK_FIELDS],
	] as const) {
		if (corpo[campo] === undefined) continue;
		const resultado = grupo(campo, corpo[campo], campos);
		if (!resultado.ok) return resultado;
		const metodo = resultado.dados.repasse_metodo;
		if (
			campo === "dados_bancarios" &&
			metodo &&
			!ADMINISTRATION_PAYMENTS.some((permitido) => permitido === metodo)
		)
			return { ok: false, mensagem: "Método de repasse inválido." };
		extras[campo] = resultado.dados;
	}
	if (corpo.telefones !== undefined) {
		const resultado = telefones(corpo.telefones, gravados);
		if (!resultado.ok) return resultado;
		extras.telefones = resultado.dados;
		extras.telefone = resultado.dados[0]?.numero ?? null;
	}
	if (corpo.privado !== undefined) {
		if (typeof corpo.privado !== "boolean") return { ok: false, mensagem: "Privacidade inválida." };
		extras.privado = corpo.privado;
	}
	for (const campo of ["acesso_usuarios", "bloqueados"] as const) {
		const valor = corpo[campo];
		if (valor === undefined) continue;
		if (!Array.isArray(valor) || valor.length > 100)
			return { ok: false, mensagem: "Seleção de usuários inválida." };
		const ids: unknown[] = valor;
		if (!ids.every((id): id is string => typeof id === "string" && UUID.test(id)))
			return { ok: false, mensagem: "Seleção de usuários inválida." };
		extras[campo] = [...new Set(ids)];
	}
	return { ok: true, dados: extras };
}

/**
 * Forma canônica de um valor para comparação: chaves ordenadas e listas como conjuntos ordenados.
 *
 * @param valor - Valor gravado ou recebido.
 *
 * @returns Texto que só muda quando o conteúdo muda.
 */
function canonico(valor: unknown): string {
	if (typeof valor === "string") {
		try {
			const lido: unknown = JSON.parse(valor);
			if (objeto(lido)) return canonico(lido);
		} catch {
			/* Texto comum. */
		}
		return JSON.stringify(valor);
	}
	if (Array.isArray(valor)) return JSON.stringify(valor.map((item) => canonico(item)).sort());
	if (objeto(valor))
		return JSON.stringify(
			Object.keys(valor)
				.sort()
				.map((chave) => [chave, canonico(valor[chave])]),
		);
	return JSON.stringify(valor ?? null);
}

/**
 * Se a gravação muda privacidade, acessos ou dados bancários do contato. Reenviar os mesmos
 * valores não conta como alteração.
 *
 * @param dados - Colunas validadas da requisição.
 * @param atual - Linha atual do contato.
 *
 * @returns Verdadeiro quando algum campo restrito muda.
 */
export function alteraRestritos(
	dados: Partial<Record<(typeof CAMPOS_RESTRITOS)[number], unknown>>,
	atual: Record<string, unknown>,
): boolean {
	return CAMPOS_RESTRITOS.some(
		(campo) => dados[campo] !== undefined && canonico(dados[campo]) !== canonico(atual[campo]),
	);
}

/**
 * Remove da resposta o que só a gestão e o criador veem: dados bancários e listas de acesso.
 *
 * @param contato - Linha do contato.
 *
 * @returns O contato sem os campos restritos.
 */
export function semRestritos<T extends Record<string, unknown>>(
	contato: T,
): Omit<T, "dados_bancarios" | "acesso_usuarios" | "bloqueados"> {
	const {
		dados_bancarios: _banco,
		acesso_usuarios: _acesso,
		bloqueados: _bloqueados,
		...resto
	} = contato;
	return resto;
}
