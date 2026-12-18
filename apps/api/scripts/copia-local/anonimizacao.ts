// Anonimização das linhas da cópia local (F-17): contatos, partes de contratos, proprietários de
// áreas mapeadas e usuários viram pessoas fictícias estáveis; o resto dos textos é coberto. Uma
// parte de contrato que é contato (pelo id, pelo documento ou pelo nome) recebe o fictício dele.
import {
	chaveAleatoriaFicticia,
	documentoFicticio,
	emailFicticio,
	numeroBancarioFicticio,
	pessoaFicticia,
	rgFicticio,
	telefoneFicticio,
} from "./pessoas";
import { cobrirJson, ehNomeCompleto, nomesDePessoas, normalizarNome } from "./textos";

import type { Pessoa } from "./pessoas";

/** Colunas de `contatos` com dados da pessoa. */
export interface LinhaContato {
	id: string;
	nome: string;
	tipo_pessoa: string | null;
	telefone: string | null;
	telefones: { ddi?: string; numero?: string }[] | null;
	email: string | null;
	cpf: string | null;
	cnpj: string | null;
	rg: string | null;
	conjuge_nome: string | null;
	dados_bancarios: Record<string, unknown> | null;
}

/** O que a anonimização sabe das pessoas reais da cópia. */
export interface Contexto {
	/** Pessoa fictícia de cada contato, pelo id. */
	pessoas: ReadonlyMap<string, Pessoa>;

	/** Pessoa fictícia pelo CPF ou CNPJ real, só dígitos. */
	porDocumento: ReadonlyMap<string, Pessoa>;

	/** Pessoa fictícia pelo nome completo real, normalizado. */
	porNome: ReadonlyMap<string, Pessoa>;

	/** Nomes completos reais, normalizados, a cobrir nos textos. */
	nomes: readonly string[];
}

const LINK_DE_CONVERSA = /wa\.me|whatsapp|^(?:tel|mailto):/i;

/** Campos que dizem que um objeto de um contrato é uma pessoa. */
const CAMPOS_DE_PARTE = ["contato_id", "cpf", "cnpj", "rg", "tipo_pessoa", "email", "telefone"];

/**
 * Se o texto tem conteúdo.
 *
 * @param valor - Valor de um campo.
 *
 * @returns Verdadeiro para texto não vazio.
 */
function preenchido(valor: unknown): valor is string {
	return typeof valor === "string" && valor.trim() !== "";
}

/**
 * Só os dígitos.
 *
 * @param valor - Texto.
 *
 * @returns Os dígitos.
 */
function digitos(valor: string): string {
	return valor.replaceAll(/\D/g, "");
}

/**
 * Monta o contexto a partir dos contatos reais e dos outros nomes reais da cópia.
 *
 * @param contatos - Contatos reais.
 * @param outrosNomes - Nomes completos reais vistos em outras tabelas.
 *
 * @returns O contexto.
 */
export function contextoDosContatos(
	contatos: readonly LinhaContato[],
	outrosNomes: readonly string[] = [],
): Contexto {
	const pessoas = new Map<string, Pessoa>();
	const porDocumento = new Map<string, Pessoa>();
	const porNome = new Map<string, Pessoa>();
	for (const contato of contatos) {
		const empresa = contato.tipo_pessoa === "juridica" || preenchido(contato.cnpj);
		const pessoa = pessoaFicticia(`contato:${contato.id}`, empresa);
		pessoas.set(contato.id, pessoa);
		for (const documento of [contato.cpf, contato.cnpj])
			if (preenchido(documento)) porDocumento.set(digitos(documento), pessoa);
		const nome = normalizarNome(contato.nome);
		if (ehNomeCompleto(nome)) porNome.set(nome, pessoa);
	}
	const nomes = [
		...contatos.flatMap((contato) => nomesDePessoas(contato)),
		...outrosNomes.map((nome) => normalizarNome(nome)).filter((nome) => ehNomeCompleto(nome)),
	];
	return { pessoas, porDocumento, porNome, nomes: [...new Set(nomes)] };
}

/**
 * Um nome real vira o fictício do contato com o mesmo nome, ou um fictício do rótulo.
 *
 * @param nome - Nome real.
 * @param rotulo - Rótulo para um fictício próprio.
 * @param contexto - Contexto da cópia.
 *
 * @returns O nome fictício.
 */
function nomeFicticio(nome: string, rotulo: string, contexto: Contexto): string {
	return (contexto.porNome.get(normalizarNome(nome)) ?? pessoaFicticia(rotulo, false)).nome;
}

/**
 * Dados bancários fictícios da pessoa; o banco, o tipo de conta e o tipo de chave PIX ficam.
 *
 * @param banco - Dados bancários reais.
 * @param pessoa - Dona da conta.
 * @param nomes - Nomes a cobrir nos demais textos.
 *
 * @returns Os dados fictícios.
 */
function anonimizarBanco(
	banco: Record<string, unknown>,
	pessoa: Pessoa,
	nomes: readonly string[],
): Record<string, unknown> {
	const rotulo = pessoa.rotulo;
	const tipoPix = typeof banco.pix_tipo === "string" ? banco.pix_tipo : "";
	const pix = (real: string) => {
		if (tipoPix.includes("cpf") || tipoPix.includes("cnpj")) return documentoFicticio(rotulo, real);
		if (tipoPix.includes("email")) return emailFicticio(rotulo);
		if (["phone", "telefone", "celular"].some((tipo) => tipoPix.includes(tipo)))
			return telefoneFicticio(rotulo, real);
		return chaveAleatoriaFicticia(rotulo);
	};
	const trocas: Readonly<Record<string, (real: string) => string>> = {
		agencia: (real) => numeroBancarioFicticio(rotulo, real, "agencia"),
		conta: (real) => numeroBancarioFicticio(rotulo, real, "conta"),
		titular: () => pessoa.nome,
		documento: (real) => documentoFicticio(rotulo, real),
		pix,
	};
	const mantidos = new Set(["banco", "tipo", "pix_tipo", "repasse_metodo"]);
	return Object.fromEntries(
		Object.entries(banco).map(([campo, valor]) => {
			const trocar = trocas[campo];
			if (trocar) return [campo, preenchido(valor) ? trocar(valor) : valor];
			return [campo, mantidos.has(campo) ? valor : cobrirJson(valor, nomes, campo)];
		}),
	);
}

/**
 * Anonimiza um contato: nome, documentos, telefones, e-mail, cônjuge e dados bancários. O que é
 * vazio continua vazio, e o mesmo número real dá o mesmo fictício em todos os campos.
 *
 * @param contato - Contato real.
 * @param contexto - Contexto da cópia.
 *
 * @returns O contato fictício, no mesmo formato.
 */
export function anonimizarContato(contato: LinhaContato, contexto: Contexto): LinhaContato {
	const pessoa =
		contexto.pessoas.get(contato.id) ??
		pessoaFicticia(`contato:${contato.id}`, contato.tipo_pessoa === "juridica");
	const rotulo = pessoa.rotulo;
	const trocar = (valor: string | null, troca: (real: string) => string) =>
		preenchido(valor) ? troca(valor) : valor;
	const banco = contato.dados_bancarios;
	return {
		...contato,
		nome: trocar(contato.nome, () => pessoa.nome) ?? contato.nome,
		telefone: trocar(contato.telefone, (real) => telefoneFicticio(rotulo, real)),
		telefones:
			contato.telefones?.map((telefone) => ({
				...telefone,
				numero:
					trocar(telefone.numero ?? null, (real) => telefoneFicticio(rotulo, real)) ?? undefined,
			})) ?? null,
		email: trocar(contato.email, () => emailFicticio(rotulo)),
		cpf: trocar(contato.cpf, (real) => documentoFicticio(rotulo, real)),
		cnpj: trocar(contato.cnpj, (real) => documentoFicticio(rotulo, real)),
		rg: trocar(contato.rg, (real) => rgFicticio(rotulo, real)),
		conjuge_nome: trocar(contato.conjuge_nome, (real) =>
			nomeFicticio(real, `${rotulo}:conjuge`, contexto),
		),
		dados_bancarios:
			banco && Object.keys(banco).length ? anonimizarBanco(banco, pessoa, contexto.nomes) : banco,
	};
}

/**
 * Se um objeto de um contrato descreve uma pessoa.
 *
 * @param valor - Objeto do JSON.
 *
 * @returns Verdadeiro para uma parte (locador, locatário, fiador, cônjuge, testemunha).
 */
function ehParte(valor: Record<string, unknown>): boolean {
	return typeof valor.nome === "string" && CAMPOS_DE_PARTE.some((campo) => campo in valor);
}

/**
 * A pessoa fictícia de uma parte: a do contato (pelo id, pelo documento ou pelo nome) ou uma
 * própria, pelo contrato e pelo lugar da parte nele, igual em todas as versões.
 *
 * @param parte - Parte real.
 * @param rotulo - Rótulo para uma pessoa própria.
 * @param contexto - Contexto da cópia.
 *
 * @returns A pessoa.
 */
function pessoaDaParte(parte: Record<string, unknown>, rotulo: string, contexto: Contexto): Pessoa {
	const id = parte.contato_id;
	const doContato = typeof id === "string" ? contexto.pessoas.get(id) : undefined;
	if (doContato) return doContato;
	for (const documento of [parte.cpf, parte.cnpj]) {
		const pessoa =
			preenchido(documento) ? contexto.porDocumento.get(digitos(documento)) : undefined;
		if (pessoa) return pessoa;
	}
	const pessoa =
		preenchido(parte.nome) ? contexto.porNome.get(normalizarNome(parte.nome)) : undefined;
	const empresa = preenchido(parte.cnpj) || parte.tipo_pessoa === "juridica";
	return pessoa ?? pessoaFicticia(rotulo, empresa);
}

/**
 * Percorre o JSON de um contrato: partes viram fictícias, bancos das partes também, e os demais
 * textos são cobertos.
 *
 * @param valor - Valor do JSON.
 * @param caminho - Rótulo do lugar do valor, como `contrato:<id>:locatarios.0`.
 * @param contexto - Contexto da cópia, com os nomes do próprio contrato.
 * @param chave - Chave em que o valor está.
 *
 * @returns O valor anonimizado.
 */
function percorrerContrato(
	valor: unknown,
	caminho: string,
	contexto: Contexto,
	chave = "",
): unknown {
	if (Array.isArray(valor))
		return valor.map((item, posicao) =>
			percorrerContrato(item, `${caminho}.${posicao}`, contexto, chave),
		);
	if (typeof valor !== "object" || valor === null) return cobrirJson(valor, contexto.nomes, chave);
	const objeto = valor as Record<string, unknown>;
	if (ehParte(objeto)) return anonimizarParte(objeto, caminho, contexto);
	const pessoaVizinha =
		typeof objeto.pessoa === "object" && objeto.pessoa !== null ?
			pessoaDaParte(objeto.pessoa as Record<string, unknown>, `${caminho}.pessoa`, contexto)
		:	undefined;
	return Object.fromEntries(
		Object.entries(objeto).map(([campo, item]) => {
			if (campo === "banco" && pessoaVizinha && typeof item === "object" && item !== null)
				return [
					campo,
					anonimizarBanco(item as Record<string, unknown>, pessoaVizinha, contexto.nomes),
				];
			return [campo, percorrerContrato(item, `${caminho}.${campo}`, contexto, campo)];
		}),
	);
}

/**
 * Anonimiza uma parte de contrato. O endereço e a profissão ficam, cobertos.
 *
 * @param parte - Parte real.
 * @param caminho - Rótulo do lugar da parte.
 * @param contexto - Contexto da cópia.
 *
 * @returns A parte fictícia.
 */
function anonimizarParte(parte: Record<string, unknown>, caminho: string, contexto: Contexto) {
	const pessoa = pessoaDaParte(parte, caminho, contexto);
	const rotulo = pessoa.rotulo;
	const trocas: Readonly<Record<string, (real: string) => string>> = {
		nome: () => pessoa.nome,
		cpf: (real) => documentoFicticio(rotulo, real),
		cnpj: (real) => documentoFicticio(rotulo, real),
		rg: (real) => rgFicticio(rotulo, real),
		email: () => emailFicticio(rotulo),
		telefone: (real) => telefoneFicticio(rotulo, real),
		representante: (real) => nomeFicticio(real, `${caminho}.representante`, contexto),
	};
	return Object.fromEntries(
		Object.entries(parte).map(([campo, valor]) => {
			const trocar = trocas[campo];
			if (trocar) return [campo, preenchido(valor) ? trocar(valor) : valor];
			if (campo === "banco" && typeof valor === "object" && valor !== null)
				return [campo, anonimizarBanco(valor as Record<string, unknown>, pessoa, contexto.nomes)];
			if (typeof valor === "object" && valor !== null)
				return [campo, percorrerContrato(valor, `${caminho}.${campo}`, contexto, campo)];
			return [campo, cobrirJson(valor, contexto.nomes, campo)];
		}),
	);
}

/**
 * O contexto com os nomes reais de um registro somados aos da cópia.
 *
 * @param contexto - Contexto da cópia.
 * @param valor - JSON do registro.
 *
 * @returns O contexto ampliado.
 */
function comNomesDe(contexto: Contexto, valor: unknown): Contexto {
	const proprios = nomesDePessoas(valor).filter((nome) => !contexto.nomes.includes(nome));
	return proprios.length ? { ...contexto, nomes: [...contexto.nomes, ...proprios] } : contexto;
}

/**
 * Anonimiza os dados de um contrato ou de uma versão dele. As partes sem contato recebem a mesma
 * pessoa fictícia em todas as versões, porque o rótulo é o contrato e o lugar da parte.
 *
 * @param dados - `contratos.dados` ou `contrato_versoes.dados`.
 * @param contratoId - Id do contrato.
 * @param contexto - Contexto da cópia.
 *
 * @returns Os dados anonimizados.
 */
export function anonimizarDadosContrato(
	dados: unknown,
	contratoId: string,
	contexto: Contexto,
): unknown {
	return percorrerContrato(dados, `contrato:${contratoId}`, comNomesDe(contexto, dados));
}

/**
 * Anonimiza uma pessoa da ficha cadastral. Quem já é um contato (pelo CPF ou CNPJ, ou pelo nome)
 * recebe os mesmos dados fictícios do contato; os outros, um fictício do rótulo. A filiação
 * (nomes de outras pessoas) é trocada por um texto fixo e os outros textos são cobertos.
 *
 * @param pessoa - Objeto da pessoa, ou o cônjuge dentro dela.
 * @param rotulo - Rótulo estável do envio e do lugar.
 * @param contexto - Contexto da cópia.
 *
 * @returns A pessoa anonimizada.
 */
function anonimizarPessoaDaFicha(
	pessoa: Record<string, unknown>,
	rotulo: string,
	contexto: Contexto,
): Record<string, unknown> {
	const documento = [pessoa.cpf, pessoa.cnpj].find(preenchido);
	const ficticia =
		(documento === undefined ? undefined : contexto.porDocumento.get(digitos(documento))) ??
		(preenchido(pessoa.nome) ? contexto.porNome.get(normalizarNome(pessoa.nome)) : undefined) ??
		pessoaFicticia(rotulo, preenchido(pessoa.cnpj));
	const trocas: Record<string, (real: string) => string> = {
		nome: () => ficticia.nome,
		cpf: (real) => documentoFicticio(ficticia.rotulo, real),
		cnpj: (real) => documentoFicticio(ficticia.rotulo, real),
		rg: (real) => rgFicticio(ficticia.rotulo, real),
		telefone: (real) => telefoneFicticio(ficticia.rotulo, real),
		email: () => emailFicticio(ficticia.rotulo),
		filiacao: () => "Filiação omitida",
	};
	return Object.fromEntries(
		Object.entries(pessoa).map(([campo, valor]) => {
			const trocar = trocas[campo];
			if (trocar) return [campo, preenchido(valor) ? trocar(valor) : valor];
			if (campo === "conjuge" && typeof valor === "object" && valor !== null)
				return [campo, anonimizarPessoaDaFicha({ ...valor }, `${rotulo}:conjuge`, contexto)];
			return [campo, cobrirJson(valor, contexto.nomes, campo)];
		}),
	);
}

/**
 * Anonimiza os dados de um envio da ficha cadastral (`cadastro_envios.dados`): a pessoa e o
 * cônjuge viram fictícios, no mesmo formato.
 *
 * @param dados - `cadastro_envios.dados`.
 * @param envioId - Id do envio.
 * @param contexto - Contexto da cópia.
 *
 * @returns Os dados anonimizados.
 */
export function anonimizarEnvio(dados: unknown, envioId: string, contexto: Contexto): unknown {
	if (typeof dados !== "object" || dados === null || Array.isArray(dados)) return dados;
	return anonimizarPessoaDaFicha({ ...dados }, `envio:${envioId}`, contexto);
}

/**
 * Anonimiza a ficha de uma área mapeada: proprietários viram fictícios e os textos são cobertos.
 *
 * @param ficha - `areas_mapeadas.ficha`.
 * @param areaId - Id da área.
 * @param contexto - Contexto da cópia.
 *
 * @returns A ficha anonimizada.
 */
export function anonimizarFicha(ficha: unknown, areaId: string, contexto: Contexto): unknown {
	if (typeof ficha !== "object" || ficha === null) return ficha;
	const ampliado = comNomesDe(contexto, ficha);
	const rotulo = `area:${areaId}`;
	return Object.fromEntries(
		Object.entries(ficha).map(([campo, valor]) => {
			if (campo === "proprietario" && preenchido(valor))
				return [campo, nomeFicticio(valor, `${rotulo}:proprietario`, ampliado)];
			if (campo === "proprietarios" && Array.isArray(valor))
				return [
					campo,
					valor.map((nome, posicao) =>
						preenchido(nome) ?
							nomeFicticio(nome, `${rotulo}:proprietarios.${posicao}`, ampliado)
						:	nome,
					),
				];
			return [campo, cobrirJson(valor, ampliado.nomes, campo)];
		}),
	);
}

/**
 * Um usuário da cópia: numerado, sem como entrar, num domínio de exemplo.
 *
 * @param posicao - Ordem do usuário (pela criação), a partir de 1.
 * @param senhaHash - Hash de uma senha aleatória descartada.
 *
 * @returns As colunas trocadas.
 */
export function anonimizarUsuario(posicao: number, senhaHash: string) {
	return {
		nome: `Usuário importado ${String(posicao)}`,
		email: `importado-${String(posicao)}@example.com`,
		senha_hash: senhaHash,
		ativo: false,
	};
}

/**
 * Tira links que são um telefone (WhatsApp, `tel:`) ou um e-mail.
 *
 * @param link - Link do anúncio.
 *
 * @returns O link, ou nulo quando ele leva a uma pessoa.
 */
export function semConversa(link: string | null): string | null {
	return link !== null && LINK_DE_CONVERSA.test(link) ? null : link;
}
