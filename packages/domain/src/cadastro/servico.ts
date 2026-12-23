// Ficha cadastral, lado da equipe: criar, listar e revogar links de ficha, listar os envios na
// fila de revisão (com os contatos que coincidem, só para a gestão) e baixar um documento.
import { createHash, randomBytes } from "node:crypto";

import { REGISTRATION_LINK_DAYS, registrationLinkInput, registrationLinkQuery } from "@crm/shared";

import { EQUIPE, exigirPerfil, GESTAO } from "../acesso/perfis";
import * as armazenamento from "../armazenamento/servico";
import { conexaoPadrao } from "../comum/conexao";
import { ErroDominio } from "../comum/erros";

import { coincidencias } from "./coincidencias";
import * as repositorio from "./repositorio";
import { cifrarToken, decifrarToken } from "./tokenCifrado";

import type { Usuario } from "../comum/tipos";

const UUID = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

/**
 * Hash do token do link, pelo qual o endereço é encontrado. O token em si só é guardado cifrado
 * (`tokenCifrado.ts`), então um vazamento do banco não abre links.
 *
 * @param token - Token do endereço do link.
 *
 * @returns O SHA-256 em hexadecimal.
 */
export function hashDoToken(token: string): string {
	return createHash("sha256").update(token).digest("hex");
}

/**
 * Se o usuário é da gestão, a única que vê todos os links e envios e que resolve duplicidades.
 *
 * @param usuario - Usuário autenticado.
 *
 * @returns Verdadeiro para administrador e gerente.
 */
export function ehGestao(usuario: Usuario): boolean {
	return GESTAO.some((perfil) => perfil === usuario.perfil);
}

/**
 * Cria um link de ficha: válido por 7 dias, de um uso (um envio) e revogável. Com um contato, a
 * ficha aprovada completa esse contato; sem ele, cria um novo.
 *
 * @param usuario - Usuário autenticado.
 * @param entrada - Corpo da requisição (`registrationLinkInput`).
 *
 * @returns O link e o endereço dele, sem o domínio.
 */
export async function criarLink(usuario: Usuario, entrada: unknown) {
	exigirPerfil(usuario, ...EQUIPE);
	const validacao = registrationLinkInput.safeParse(entrada);
	if (!validacao.success)
		throw new ErroDominio("Confira os dados do link.", 400, {
			campos: Object.fromEntries(
				validacao.error.issues.map((problema) => [
					String(problema.path[0] ?? "formulario"),
					problema.message,
				]),
			),
		});
	const dados = validacao.data;
	const { banco } = conexaoPadrao();
	const gestao = ehGestao(usuario);
	if (dados.papel === "fiador") {
		const encontrado =
			dados.locatario_contato_id ?
				await repositorio.contatoAcessivel(banco, usuario, dados.locatario_contato_id)
			:	await repositorio.envioDeLocatarioAcessivel(
					banco,
					dados.locatario_envio_id ?? "",
					usuario,
					gestao,
				);
		if (!encontrado) throw new ErroDominio("Locatário não encontrado.", 404);
	} else if (dados.contato_id) {
		const contato = await repositorio.contatoAcessivel(banco, usuario, dados.contato_id);
		if (!contato) throw new ErroDominio("Contato não encontrado.", 404);
		if (contato.tipo_pessoa === "juridica")
			throw new ErroDominio("A ficha cadastral por link é só para pessoa física.");
	}
	const token = randomBytes(32).toString("base64url");
	const id = await repositorio.inserirLink(banco, {
		token_hash: hashDoToken(token),
		token_cifrado: cifrarToken(token),
		papel: dados.papel,
		modalidade: dados.papel === "locatario" ? dados.modalidade : "fiador",
		contato_id: dados.papel === "locatario" ? (dados.contato_id ?? null) : null,
		locatario_contato_id: dados.papel === "fiador" ? (dados.locatario_contato_id ?? null) : null,
		locatario_envio_id: dados.papel === "fiador" ? (dados.locatario_envio_id ?? null) : null,
		criado_por: usuario.id,
		expira_em: new Date(Date.now() + REGISTRATION_LINK_DAYS * 24 * 60 * 60 * 1000),
	});
	const link = id && (await repositorio.buscarLink(banco, id, usuario, gestao));
	if (!link) throw new ErroDominio("Não foi possível salvar o link.", 500);
	return { ...paraResposta(link), url: enderecoDoToken(token) };
}

/**
 * Endereço público de um link.
 *
 * @param token - Token do link.
 *
 * @returns O caminho, sem o domínio.
 */
function enderecoDoToken(token: string): string {
	return `/cadastro/publico/${token}`;
}

/**
 * Link como o contrato o envia: datas em ISO e o endereço, só enquanto a ficha pode ser preenchida.
 *
 * @param link - Link lido do banco.
 *
 * @returns O link, sem o token cifrado.
 */
function paraResposta(link: Awaited<ReturnType<typeof repositorio.listarLinks>>[number]) {
	const { token_cifrado: tokenCifrado, ...dados } = link;
	const aberto =
		!link.revogado_em &&
		link.expira_em.getTime() > Date.now() &&
		(link.envio_status === null || link.envio_status === "rascunho");
	const token = aberto ? decifrarToken(tokenCifrado) : null;
	return {
		...dados,
		url: token && enderecoDoToken(token),
		expira_em: link.expira_em.toISOString(),
		revogado_em: link.revogado_em?.toISOString() ?? null,
		criado_em: link.criado_em.toISOString(),
	};
}

/**
 * Links que o usuário vê: todos para a gestão, os próprios para o corretor.
 *
 * @param usuario - Usuário autenticado.
 * @param consulta - Query da requisição (`registrationLinkQuery`); `contato_id` filtra pelo contato.
 *
 * @returns Os links, do mais novo ao mais antigo.
 */
export async function listarLinks(usuario: Usuario, consulta: unknown) {
	exigirPerfil(usuario, ...EQUIPE);
	const filtro = registrationLinkQuery.safeParse(consulta);
	if (!filtro.success) throw new ErroDominio("Contato inválido.");
	const links = await repositorio.listarLinks(
		conexaoPadrao().banco,
		usuario,
		ehGestao(usuario),
		filtro.data.contato_id,
	);
	return links.map((link) => paraResposta(link));
}

/**
 * Revoga um link: o endereço deixa de abrir. O envio já feito continua na fila.
 *
 * @param usuario - Usuário autenticado.
 * @param id - Id do link.
 */
export async function revogarLink(usuario: Usuario, id: string) {
	exigirPerfil(usuario, ...EQUIPE);
	if (
		!UUID.test(id) ||
		!(await repositorio.revogarLink(conexaoPadrao().banco, id, usuario, ehGestao(usuario)))
	)
		throw new ErroDominio("Link não encontrado ou já revogado.", 404);
}

/**
 * Lista os envios da fila de revisão. A gestão recebe também os contatos que coincidem: com o
 * mesmo CPF ou CNPJ (duplicados) e com o mesmo telefone ou e-mail (semelhantes, só um aviso).
 *
 * @param usuario - Usuário autenticado.
 *
 * @returns Os envios enviados, do mais novo ao mais antigo.
 */
export async function listarEnvios(usuario: Usuario) {
	exigirPerfil(usuario, ...EQUIPE);
	const { banco } = conexaoPadrao();
	const gestao = ehGestao(usuario);
	const envios = await repositorio.listarEnvios(banco, usuario, gestao);
	const documentos = await repositorio.documentosDosEnvios(
		banco,
		envios.map((envio) => envio.id),
	);
	return Promise.all(
		envios.map(async ({ link_contato_id: contatoId, ...envio }) => ({
			...envio,
			enviado_em: (envio.enviado_em ?? new Date(0)).toISOString(),
			documentos: documentos.filter((documento) => documento.envio_id === envio.id),
			...(gestao ?
				{
					...(await coincidencias(banco, envio.dados)),
					link_contato: await repositorio.contatoParaRevisao(banco, contatoId),
				}
			:	{}),
		})),
	);
}

/**
 * Baixa um documento de um envio, dentro do escopo do usuário.
 *
 * @param usuario - Usuário autenticado.
 * @param envioId - Id do envio.
 * @param documentoId - Id do documento.
 *
 * @returns Nome, tipo e bytes.
 */
export async function lerDocumento(usuario: Usuario, envioId: string, documentoId: string) {
	exigirPerfil(usuario, ...EQUIPE);
	const naoEncontrado = () => new ErroDominio("Documento não encontrado.", 404);
	if (!UUID.test(envioId) || !UUID.test(documentoId)) throw naoEncontrado();
	const documento = await repositorio.lerDocumento(
		conexaoPadrao().banco,
		envioId,
		documentoId,
		usuario,
		ehGestao(usuario),
	);
	const conteudo = documento && (await armazenamento.lerBytes(documento.objeto_id));
	if (!documento || !conteudo) throw naoEncontrado();
	return { nome: documento.nome, mime: documento.mime, conteudo };
}
