// Revisão dos envios da ficha cadastral. Aprovar cria ou atualiza o contato, com o cônjuge e os
// documentos; rejeitar só encerra o envio. Duplicidade (mesmo CPF ou CNPJ) nunca é unida sozinha:
// só a gestão escolhe o contato correto e, onde os dados divergem, o valor de cada campo.
import { registrationReviewInput } from "@crm/shared";

import { EQUIPE, exigirPerfil } from "../acesso/perfis";
import * as armazenamento from "../armazenamento/servico";
import { conexaoPadrao } from "../comum/conexao";
import { ErroDominio } from "../comum/erros";
import * as documentosContato from "../contatos/documentos";
import * as contatos from "../contatos/servico";

import { coincidencias } from "./coincidencias";
import { exigeConjuge, resolverConflitos } from "./regras";
import * as repositorio from "./repositorio";
import { ehGestao } from "./servico";

import type { Banco } from "@crm/database";
import type { RegistrationDraftData } from "@crm/shared";

import type { Usuario } from "../comum/tipos";

/** Categoria do documento do contato para cada tipo de documento da ficha. */
const CATEGORIA_NO_CONTATO = new Map([
	["identidade", "identidade"],
	["residencia", "residencia"],
	["renda_ir", "renda"],
	["certidao_casamento", "outros"],
]);

type ContatoCoincidente = Awaited<ReturnType<typeof repositorio.contatosComChaves>>[number];
type EnvioPendente = NonNullable<Awaited<ReturnType<typeof repositorio.buscarEnvio>>>;

/** Uma pessoa do envio já com o contato que recebe os dados e os dados que serão gravados. */
interface PessoaResolvida {
	dados: Record<string, unknown>;
	contatoId: string | undefined;
}

/**
 * Contato que recebe os dados de uma pessoa da ficha. Com duplicidade (mesmo CPF ou CNPJ), só a
 * gestão decide, e o contato tem de ser um dos duplicados; sem duplicidade, a gestão pode ainda
 * escolher um contato semelhante (mesmo telefone ou e-mail), e o corretor, nenhum.
 *
 * @param usuario - Quem revisa.
 * @param quem - Rótulo da pessoa, para a mensagem.
 * @param escolhido - Contato escolhido na revisão, se houve.
 * @param encontrados - Contatos que coincidem com a pessoa.
 * @param encontrados.duplicados - Mesmo CPF ou CNPJ.
 * @param encontrados.semelhantes - Mesmo telefone ou e-mail.
 *
 * @returns O contato a atualizar, ou `undefined` para criar um novo.
 */
function contatoDaPessoa(
	usuario: Usuario,
	quem: string,
	escolhido: string | undefined,
	encontrados: { duplicados: ContatoCoincidente[]; semelhantes: ContatoCoincidente[] },
): ContatoCoincidente | undefined {
	const { duplicados, semelhantes } = encontrados;
	if (duplicados.length) {
		if (!ehGestao(usuario))
			throw new ErroDominio(
				`${quem}: há um contato com o mesmo CPF ou CNPJ. A gestão precisa resolver a duplicidade.`,
				403,
			);
		const escolhida = duplicados.find((contato) => contato.id === escolhido);
		if (!escolhida)
			throw new ErroDominio(`${quem}: escolha o contato correto para resolver a duplicidade.`, 409);
		return escolhida;
	}
	if (!escolhido) return undefined;
	if (!ehGestao(usuario))
		throw new ErroDominio("Somente a gestão escolhe um contato existente para unir.", 403);
	const escolhida = semelhantes.find((contato) => contato.id === escolhido);
	if (!escolhida)
		throw new ErroDominio(`${quem}: o contato escolhido não coincide com o envio.`, 400);
	return escolhida;
}

/**
 * Contato de um envio cujo link nasceu desse contato: é ele que recebe os dados, e só a gestão
 * aprova. Um CPF ou CNPJ que não bate, ou que já é de outro contato, impede a aprovação, para
 * nunca misturar duas pessoas.
 *
 * @param usuario - Quem revisa.
 * @param contato - Contato do link.
 * @param pessoa - Dados da ficha.
 * @param duplicados - Contatos com o mesmo CPF ou CNPJ da ficha.
 *
 * @returns O contato do link.
 */
function conferirContatoDoLink(
	usuario: Usuario,
	contato: ContatoCoincidente,
	pessoa: RegistrationDraftData,
	duplicados: ContatoCoincidente[],
): ContatoCoincidente {
	if (!ehGestao(usuario))
		throw new ErroDominio("Somente a gestão aprova a ficha de um contato existente.", 403);
	const comparavel = (valor: string | null | undefined) =>
		(valor ?? "").replaceAll(/[^a-z\d]/gi, "").toUpperCase();
	for (const [rotulo, atual, novo] of [
		["CPF", contato.cpf, pessoa.cpf],
		["CNPJ", contato.cnpj, pessoa.cnpj],
	] as const)
		if (comparavel(atual) && comparavel(atual) !== comparavel(novo))
			throw new ErroDominio(
				`O ${rotulo} da ficha (${novo?.trim() || "não informado"}) é diferente do ${rotulo} de ${contato.nome} (${atual ?? ""}). Rejeite o envio e mande um novo link.`,
				409,
			);
	const outro = duplicados.find((duplicado) => duplicado.id !== contato.id);
	if (outro)
		throw new ErroDominio(
			`O CPF ou CNPJ da ficha já é de outro contato (${outro.nome}). Confira os dois contatos antes de aprovar.`,
			409,
		);
	return contato;
}

/**
 * Junta os dados da ficha aos do contato escolhido; sem escolha de valor onde divergem, recusa.
 *
 * @param pessoa - Dados da ficha.
 * @param contato - Contato que recebe os dados, ou `undefined` para criar um.
 * @param escolhas - Valor escolhido para cada campo em que divergem.
 * @param prefixo - `conjuge.` para o cônjuge, vazio para a pessoa.
 *
 * @returns Os dados a gravar, com cpf, cnpj e tipo de pessoa.
 */
function resolverPessoa(
	pessoa: RegistrationDraftData,
	contato: ContatoCoincidente | undefined,
	escolhas: RegistrationDraftData | undefined,
	prefixo: string,
): Record<string, unknown> {
	const resolvido = resolverConflitos(pessoa, contato, escolhas);
	if (resolvido.pendencias.length)
		throw new ErroDominio("Escolha o valor correto de cada campo em conflito.", 409, {
			campos: Object.fromEntries(
				resolvido.pendencias.map((campo) => [`${prefixo}${campo}`, "Escolha o dado correto."]),
			),
		});
	const cpf = pessoa.cpf?.trim();
	const cnpj = pessoa.cnpj?.trim();
	return {
		...resolvido.dados,
		tipo_pessoa: cnpj && !cpf ? "juridica" : "fisica",
		...(cpf ? { cpf } : {}),
		...(cnpj ? { cnpj } : {}),
	};
}

/**
 * Confere, antes de gravar, que o vínculo de cônjuge pode ser feito: nenhuma das duas pessoas
 * pode ter outro cônjuge.
 *
 * @param usuario - Quem revisa.
 * @param principalId - Contato existente da pessoa, se houver.
 * @param conjugeId - Contato existente do cônjuge, se houver.
 */
async function conferirConjuges(
	usuario: Usuario,
	principalId: string | undefined,
	conjugeId: string | undefined,
) {
	for (const [existente, outro] of [
		[principalId, conjugeId],
		[conjugeId, principalId],
	] as const) {
		if (!existente) continue;
		const relacao = await contatos.conjugeDoContato(usuario, existente);
		if (relacao.possui_conjuge && relacao.conjuge_id !== outro)
			throw new ErroDominio(
				"Um dos contatos já tem outro cônjuge vinculado. Revise esse vínculo antes de aprovar o envio.",
				409,
			);
	}
}

/**
 * Confere os dados de uma pessoa do envio como o cadastro de contato os conferirá, sem gravar, e
 * diz de quem é o dado recusado.
 *
 * @param usuario - Quem revisa.
 * @param rotulo - De quem são os dados.
 * @param pessoa - Dados e contato que os receberá.
 */
async function conferirPessoa(usuario: Usuario, rotulo: string, pessoa: PessoaResolvida) {
	try {
		await contatos.conferirContato(usuario, pessoa.dados, pessoa.contatoId);
	} catch (erro) {
		if (!(erro instanceof ErroDominio)) throw erro;
		throw new ErroDominio(`${rotulo}: ${erro.message}`, erro.status, { cause: erro });
	}
}

/**
 * Leva os documentos do envio para os contatos e os apaga do envio. Um a um, para que uma nova
 * tentativa depois de uma falha continue de onde parou. Documentos de um cônjuge que a ficha não
 * tem são descartados.
 *
 * @param banco - Conexão.
 * @param usuario - Quem revisa.
 * @param envioId - Id do envio.
 * @param contatoPorPessoa - Contato de cada pessoa.
 * @param contatoPorPessoa.principal - Contato da pessoa.
 * @param contatoPorPessoa.conjuge - Contato do cônjuge, se a ficha tem um.
 */
async function levarDocumentos(
	banco: Banco,
	usuario: Usuario,
	envioId: string,
	contatoPorPessoa: { principal: string; conjuge: string | undefined },
) {
	for (const documento of await repositorio.documentosDosEnvios(banco, [envioId])) {
		const contatoId =
			documento.pessoa === "conjuge" ? contatoPorPessoa.conjuge : contatoPorPessoa.principal;
		if (contatoId) {
			const guardado = await repositorio.lerDocumento(banco, envioId, documento.id, usuario, true);
			const conteudo = guardado && (await armazenamento.lerBytes(guardado.objeto_id));
			if (!conteudo)
				throw new ErroDominio("Um documento do envio não foi encontrado no armazenamento.", 409);
			await documentosContato.anexarDocumento(usuario, contatoId, {
				mime: documento.mime,
				conteudo,
				nome: encodeURIComponent(documento.nome),
				tipo: CATEGORIA_NO_CONTATO.get(documento.tipo) ?? "outros",
			});
		}
		const objetoId = await repositorio.removerDocumento(banco, documento.id);
		if (objetoId) await armazenamento.soltarELimpar([objetoId]);
	}
}

/**
 * Anotação do histórico do contato com o que a ficha trouxe e o contato não guarda.
 *
 * @param envio - Envio aprovado.
 * @param envio.id - Id do envio.
 * @param envio.dados - Dados da ficha.
 *
 * @returns O texto da anotação.
 */
function historicoDaAprovacao(envio: { id: string; dados: RegistrationDraftData }): string {
	const extras = [
		envio.dados.data_nascimento ? `Nascimento: ${envio.dados.data_nascimento}` : "",
		envio.dados.filiacao ? `Filiação: ${envio.dados.filiacao}` : "",
	].filter(Boolean);
	return `Ficha cadastral aprovada (envio ${envio.id}).${extras.length ? ` ${extras.join(". ")}.` : ""}`;
}

/**
 * Aprova um envio: grava a pessoa (e o cônjuge) como contato, vincula o casal, leva os documentos
 * e conclui a revisão. Uma reserva impede duas aprovações ao mesmo tempo.
 *
 * @param usuario - Quem revisa.
 * @param envio - Envio pendente.
 * @param entrada - Escolhas da revisão.
 *
 * @returns O resultado da revisão.
 */
async function aprovar(
	usuario: Usuario,
	envio: EnvioPendente,
	entrada: ReturnType<typeof registrationReviewInput.parse>,
) {
	const { banco } = conexaoPadrao();
	const encontrados = await coincidencias(banco, envio.dados);
	const dadosConjuge = exigeConjuge(envio.dados.estado_civil) ? envio.dados.conjuge : undefined;
	if (!dadosConjuge && entrada.conjuge_contato_id)
		throw new ErroDominio("Este envio não tem cônjuge.", 400);
	const contatoDoLink = await repositorio.contatoParaRevisao(banco, envio.link_contato_id);
	const contatoPrincipal =
		contatoDoLink ?
			conferirContatoDoLink(usuario, contatoDoLink, envio.dados, encontrados.duplicados)
		:	contatoDaPessoa(usuario, "Dados da pessoa", entrada.contato_id, {
				duplicados: encontrados.duplicados,
				semelhantes: encontrados.semelhantes,
			});
	const contatoConjuge =
		dadosConjuge &&
		contatoDaPessoa(usuario, "Dados do cônjuge", entrada.conjuge_contato_id, {
			duplicados: encontrados.duplicados_conjuge,
			semelhantes: encontrados.semelhantes_conjuge,
		});
	if (contatoPrincipal && contatoPrincipal.id === contatoConjuge?.id)
		throw new ErroDominio("A pessoa e o cônjuge não podem ser o mesmo contato.", 400);
	// Tudo é conferido antes de gravar, para uma recusa não deixar o primeiro contato alterado.
	const principal: PessoaResolvida = {
		dados: resolverPessoa(envio.dados, contatoPrincipal, entrada.dados_principal, ""),
		contatoId: contatoPrincipal?.id,
	};
	const conjuge: PessoaResolvida | undefined = dadosConjuge && {
		dados: resolverPessoa(dadosConjuge, contatoConjuge, entrada.dados_conjuge, "conjuge."),
		contatoId: contatoConjuge?.id,
	};
	if (conjuge) await conferirConjuges(usuario, principal.contatoId, conjuge.contatoId);
	await conferirPessoa(usuario, "Dados da pessoa", principal);
	if (conjuge) await conferirPessoa(usuario, "Dados do cônjuge", conjuge);
	if (!(await repositorio.reservarAprovacao(banco, envio.id)))
		throw new ErroDominio("Este envio já está sendo aprovado ou já foi revisado.", 409);
	try {
		const contato = await contatos.salvarContato(usuario, principal.dados, principal.contatoId);
		const contatoConjugeGravado =
			conjuge && (await contatos.salvarContato(usuario, conjuge.dados, conjuge.contatoId));
		if (contatoConjugeGravado)
			await contatos.alterarRelacao(usuario, contato.id, {
				contato_id: contatoConjugeGravado.id,
				tipo: "conjuge",
			});
		await contatos.anotarHistorico(usuario, contato.id, historicoDaAprovacao(envio));
		await levarDocumentos(banco, usuario, envio.id, {
			principal: contato.id,
			conjuge: contatoConjugeGravado?.id,
		});
		if (
			!(await repositorio.concluirRevisao(banco, envio.id, {
				status: "aprovado",
				usuarioId: usuario.id,
				contatoId: contato.id,
				aprovando: true,
			}))
		)
			throw new ErroDominio("Este envio já foi revisado.", 409);
		return { id: envio.id, status: "aprovado" as const, contato_id: contato.id };
	} catch (erro) {
		await repositorio.liberarAprovacao(banco, envio.id);
		throw erro;
	}
}

/**
 * Aprova ou rejeita um envio da fila. O corretor só revisa envios dos próprios links.
 *
 * @param usuario - Usuário autenticado.
 * @param envioId - Id do envio.
 * @param entrada - Corpo da requisição (`registrationReviewInput`).
 *
 * @returns O resultado da revisão.
 */
export async function revisarEnvio(usuario: Usuario, envioId: string, entrada: unknown) {
	exigirPerfil(usuario, ...EQUIPE);
	const validacao = registrationReviewInput.safeParse(entrada);
	if (!validacao.success) throw new ErroDominio("Ação de revisão inválida.");
	const { banco } = conexaoPadrao();
	const envio = await repositorio.buscarEnvio(banco, envioId, usuario, ehGestao(usuario));
	if (envio?.status !== "pendente")
		throw new ErroDominio("Envio não encontrado ou já revisado.", 404);
	if (validacao.data.acao === "rejeitar") {
		if (
			!(await repositorio.concluirRevisao(banco, envio.id, {
				status: "rejeitado",
				usuarioId: usuario.id,
				aprovando: false,
			}))
		)
			throw new ErroDominio("Este envio já foi revisado ou está sendo aprovado.", 409);
		return { id: envio.id, status: "rejeitado" as const };
	}
	return aprovar(usuario, envio, validacao.data);
}
