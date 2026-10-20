import {
	ADMINISTRATION_PAYMENTS,
	CONTACT_ADDRESS_FIELDS,
	CONTACT_BANK_FIELDS,
	CONTACT_FIELD_MAX,
	CONTACT_PHONES_MAX,
	CONTACT_QUALIFICATION_FIELDS,
	CONTACT_QUALIFICATION_MAX,
	CONTACT_SEXES,
} from "@crm/shared";

const UUID = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

/** Telefone gravado: número internacional só com dígitos após `+`, e o DDI escolhido. */
interface Telefone {
	numero: string;
	ddi?: string;
}

/** Colunas do cadastro completo, prontas para gravar (JSONB como texto). */
export interface ExtrasContato {
	sexo?: string | null;
	nacionalidade?: string | null;
	estado_civil?: string | null;
	profissao?: string | null;
	orgao_expedidor?: string | null;
	endereco?: string;
	dados_bancarios?: string;
	telefones?: string;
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
 * @param v - Valor recebido.
 *
 * @returns Verdadeiro para um dos valores de `CONTACT_SEXES`.
 */
function ehSexo(v: unknown): v is (typeof CONTACT_SEXES)[number] {
	return CONTACT_SEXES.some((s) => s === v);
}

/**
 * Objeto simples (não nulo, não lista).
 *
 * @param v - Valor recebido.
 *
 * @returns Verdadeiro para objetos simples.
 */
function objeto(v: unknown): v is Record<string, unknown> {
	return typeof v === "object" && v !== null && !Array.isArray(v);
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
	for (const c of campos) {
		const v = valor[c];
		if (v == null) continue;
		if (typeof v !== "string" || v.length > CONTACT_FIELD_MAX)
			return { ok: false, mensagem: `Campo inválido: ${c}` };
		dados[c] = v.trim();
	}
	return { ok: true, dados };
}

/**
 * Normaliza os telefones: sem `+`, o número é brasileiro (DDI 55); brasileiros têm DDD e 8 ou 9
 * dígitos; o DDI informado precisa iniciar o número.
 *
 * @param valor - Lista recebida.
 *
 * @returns Os telefones em formato internacional, ou a mensagem do erro.
 */
function telefones(
	valor: unknown,
): { ok: true; dados: Telefone[] } | { ok: false; mensagem: string } {
	if (!Array.isArray(valor) || valor.length > CONTACT_PHONES_MAX)
		return { ok: false, mensagem: `Informe até ${String(CONTACT_PHONES_MAX)} telefones.` };
	const lista: unknown[] = valor;
	const dados: Telefone[] = [];
	for (const t of lista) {
		if (!objeto(t) || typeof t.numero !== "string" || !/^\+?[0-9() .-]{8,25}$/.test(t.numero))
			return { ok: false, mensagem: "Telefone inválido." };
		let n = t.numero.replace(/\D/g, "");
		if (!t.numero.startsWith("+")) n = "55" + n;
		if ((n.startsWith("55") && ![12, 13].includes(n.length)) || n.length < 8 || n.length > 15)
			return { ok: false, mensagem: "Revise o DDI, DDD e número do telefone." };
		const ddi = t.ddi;
		if (
			ddi !== undefined &&
			(typeof ddi !== "string" || !/^[1-9][0-9]{0,2}$/.test(ddi) || !n.startsWith(ddi))
		)
			return { ok: false, mensagem: "Código do país inválido." };
		dados.push({ numero: "+" + n, ...(ddi ? { ddi } : {}) });
	}
	if (new Set(dados.map((t) => t.numero)).size !== dados.length)
		return { ok: false, mensagem: "Telefone repetido neste contato." };
	return { ok: true, dados };
}

/**
 * Valida os campos do cadastro completo de um contato. Campos ausentes não são alterados;
 * a lista de telefones também define o telefone principal (o primeiro).
 *
 * @param b - Corpo da requisição.
 *
 * @returns As colunas a gravar, ou a mensagem do erro.
 */
export function validarExtras(b: Record<string, unknown>): ValidacaoExtras {
	const d: ExtrasContato = {};
	if (b.sexo !== undefined) {
		const sexo = b.sexo;
		if (sexo !== null && !ehSexo(sexo)) return { ok: false, mensagem: "Sexo inválido." };
		d.sexo = sexo;
	}
	for (const k of CONTACT_QUALIFICATION_FIELDS) {
		const v = b[k];
		if (v === undefined) continue;
		if (v !== null && (typeof v !== "string" || v.length > CONTACT_QUALIFICATION_MAX))
			return { ok: false, mensagem: `Campo inválido: ${k}` };
		d[k] = v?.trim() || null;
	}
	for (const [k, campos] of [
		["endereco", CONTACT_ADDRESS_FIELDS],
		["dados_bancarios", CONTACT_BANK_FIELDS],
	] as const) {
		if (b[k] === undefined) continue;
		const r = grupo(k, b[k], campos);
		if (!r.ok) return r;
		if (
			k === "dados_bancarios" &&
			r.dados.repasse_metodo &&
			!ADMINISTRATION_PAYMENTS.some((m) => m === r.dados.repasse_metodo)
		)
			return { ok: false, mensagem: "Método de repasse inválido." };
		d[k] = JSON.stringify(r.dados);
	}
	if (b.telefones !== undefined) {
		const r = telefones(b.telefones);
		if (!r.ok) return r;
		d.telefones = JSON.stringify(r.dados);
		d.telefone = r.dados[0]?.numero ?? null;
	}
	if (b.privado !== undefined) {
		if (typeof b.privado !== "boolean") return { ok: false, mensagem: "Privacidade inválida." };
		d.privado = b.privado;
	}
	for (const k of ["acesso_usuarios", "bloqueados"] as const) {
		const v = b[k];
		if (v === undefined) continue;
		if (!Array.isArray(v) || v.length > 100)
			return { ok: false, mensagem: "Seleção de usuários inválida." };
		const ids: unknown[] = v;
		if (!ids.every((id): id is string => typeof id === "string" && UUID.test(id)))
			return { ok: false, mensagem: "Seleção de usuários inválida." };
		d[k] = [...new Set(ids)];
	}
	return { ok: true, dados: d };
}

/**
 * Forma canônica de um valor para comparação: chaves ordenadas e listas como conjuntos ordenados.
 *
 * @param v - Valor gravado ou recebido.
 *
 * @returns Texto que só muda quando o conteúdo muda.
 */
function canonico(v: unknown): string {
	if (typeof v === "string") {
		try {
			const lido: unknown = JSON.parse(v);
			if (objeto(lido)) return canonico(lido);
		} catch {
			/* Texto comum. */
		}
		return JSON.stringify(v);
	}
	if (Array.isArray(v)) return JSON.stringify(v.map((x) => canonico(x)).sort());
	if (objeto(v))
		return JSON.stringify(
			Object.keys(v)
				.sort()
				.map((k) => [k, canonico(v[k])]),
		);
	return JSON.stringify(v ?? null);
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
export function alteraRestritos(dados: ExtrasContato, atual: Record<string, unknown>): boolean {
	return CAMPOS_RESTRITOS.some(
		(k) => dados[k] !== undefined && canonico(dados[k]) !== canonico(atual[k]),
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
