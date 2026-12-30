// Ficha cadastral, lado do cliente: quem tem o link abre o formulário, salva o rascunho, anexa
// os documentos e envia. Não há conta nem sessão: o token do endereço é a credencial, e o banco
// guarda só o hash dele.
import {
	REGISTRATION_DOCUMENT_FORMATS,
	REGISTRATION_DOCUMENT_MAX_BYTES,
	REGISTRATION_DOCUMENT_PERSONS,
	REGISTRATION_DOCUMENT_TYPES,
	registrationDraftInput,
	registrationSubmitInput,
	VERSAO_DO_TERMO,
} from "@crm/shared";

import { documentoValido } from "../armazenamento/conteudo";
import * as armazenamento from "../armazenamento/servico";
import { conexaoPadrao, emTransacao } from "../comum/conexao";
import { ErroDominio } from "../comum/erros";

import { ehCasado, validarEnvio } from "./regras";
import * as repositorio from "./repositorio";
import { hashDoToken } from "./servico";

/** Formato do token: 32 bytes em base64url. */
const FORMATO_TOKEN = /^[A-Za-z0-9_-]{43}$/;

const linkInvalido = () => new ErroDominio("Link inválido ou expirado.", 404);
const jaEnviado = () => new ErroDominio("Este cadastro já foi enviado para revisão.", 409);

/**
 * Link válido do token, ou o erro 404 que não diz se o link nunca existiu, expirou ou foi revogado.
 *
 * @param token - Token do endereço.
 *
 * @returns O link.
 */
async function linkDoToken(token: string) {
	if (!FORMATO_TOKEN.test(token)) throw linkInvalido();
	const link = await repositorio.buscarLinkPublico(conexaoPadrao().banco, hashDoToken(token));
	if (!link) throw linkInvalido();
	return link;
}

/**
 * Abre o formulário: o papel, a modalidade, o nome do locatário (num link de fiador), o rascunho
 * salvo e os documentos já anexados, para quem volta ao link continuar de onde parou.
 *
 * @param token - Token do endereço.
 *
 * @returns O que o formulário mostra.
 */
export async function abrirFormulario(token: string) {
	const link = await linkDoToken(token);
	const { banco } = conexaoPadrao();
	const envio = await repositorio.envioDoLink(banco, link.id);
	const documentos = envio ? await repositorio.documentosDosEnvios(banco, [envio.id]) : [];
	return {
		papel: link.papel,
		modalidade: link.modalidade,
		contato_nome: link.contato_nome,
		locatario_nome: link.locatario_nome,
		expira_em: link.expira_em.toISOString(),
		enviado: envio !== undefined && envio.status !== "rascunho",
		dados: envio?.dados ?? {},
		documentos: documentos.map(({ pessoa, tipo, nome }) => ({ pessoa, tipo, nome })),
	};
}

/**
 * Salva o rascunho; cada gravação substitui a anterior.
 *
 * @param token - Token do endereço.
 * @param entrada - Corpo da requisição (`registrationDraftInput`).
 *
 * @returns O envio e seu estado.
 */
export async function salvarRascunho(token: string, entrada: unknown) {
	const link = await linkDoToken(token);
	const validacao = registrationDraftInput.safeParse(entrada);
	if (!validacao.success) throw new ErroDominio("Confira os dados do formulário.");
	return emTransacao(async ({ banco }) => {
		const envio = await repositorio.travarEnvioDoLink(banco, link.id);
		if (envio?.status !== "rascunho") throw jaEnviado();
		await repositorio.gravarRascunho(banco, envio.id, validacao.data.dados);
		return { id: envio.id, status: "rascunho" as const };
	});
}

/**
 * Anexa um documento ao rascunho; um novo do mesmo tipo e da mesma pessoa substitui o anterior.
 * O conteúdo é conferido pelos bytes (PDF íntegro ou imagem do tipo declarado), até 10 MB.
 *
 * @param token - Token do endereço.
 * @param arquivo - Arquivo recebido.
 * @param arquivo.conteudo - Bytes recebidos.
 * @param arquivo.mime - Tipo declarado.
 * @param arquivo.nome - Nome, ainda codificado como componente de URL.
 * @param entrada - Pessoa e tipo do documento, da rota.
 * @param entrada.pessoa - `principal` ou `conjuge`.
 * @param entrada.tipo - Tipo do documento.
 *
 * @returns Os metadados do documento.
 */
export async function anexarDocumento(
	token: string,
	arquivo: { conteudo: unknown; mime: string; nome: string | undefined },
	entrada: { pessoa: unknown; tipo: unknown },
) {
	const link = await linkDoToken(token);
	const pessoa = REGISTRATION_DOCUMENT_PERSONS.find((opcao) => opcao === entrada.pessoa);
	const tipo = REGISTRATION_DOCUMENT_TYPES.find((opcao) => opcao === entrada.tipo);
	if (!pessoa || !tipo) throw new ErroDominio("Pessoa ou tipo de documento inválido.");
	if (pessoa === "conjuge" && tipo === "certidao_casamento")
		throw new ErroDominio("A certidão de casamento é anexada pela própria pessoa casada.");
	const { conteudo, mime } = arquivo;
	if (
		!REGISTRATION_DOCUMENT_FORMATS.some((formato) => formato === mime) ||
		!documentoValido(conteudo, mime, REGISTRATION_DOCUMENT_MAX_BYTES)
	)
		throw new ErroDominio("Envie PDF, JPEG, PNG ou WebP válido, até 10 MB.");
	let nome: string;
	try {
		nome = decodeURIComponent(arquivo.nome ?? "").trim();
	} catch {
		throw new ErroDominio("Nome de arquivo inválido.");
	}
	if (!nome || nome.length > 160 || /[\\/\p{Cc}]/u.test(nome))
		throw new ErroDominio("Nome de arquivo inválido.");
	const objetoId = await armazenamento.guardar(conteudo, mime);
	try {
		const { documento, substituido } = await emTransacao(async ({ banco }) => {
			const envio = await repositorio.travarEnvioDoLink(banco, link.id);
			if (envio?.status !== "rascunho") throw jaEnviado();
			if (tipo === "certidao_casamento" && !ehCasado(envio.dados.estado_civil))
				throw new ErroDominio(
					"A certidão de casamento é só para quem é casado(a): salve o estado civil antes de anexá-la.",
				);
			return {
				substituido: await repositorio.objetoDoDocumento(banco, envio.id, pessoa, tipo),
				documento: await repositorio.gravarDocumento(banco, {
					envio_id: envio.id,
					pessoa,
					tipo,
					nome,
					mime,
					objeto_id: objetoId,
				}),
			};
		});
		if (substituido) await armazenamento.soltar([substituido]);
		return documento;
	} catch (erro) {
		await armazenamento.soltar([objetoId]);
		throw erro;
	}
}

/**
 * Envia a ficha para a revisão: confere os campos, os documentos e o aceite do termo em vigor, e
 * passa o rascunho a pendente. Depois disso, nada mais muda pelo link.
 *
 * @param token - Token do endereço.
 * @param entrada - Corpo da requisição (`registrationSubmitInput`).
 *
 * @returns O envio e seu estado.
 */
export async function enviar(token: string, entrada: unknown) {
	const link = await linkDoToken(token);
	const aceite = registrationSubmitInput.safeParse(entrada);
	const aceito = aceite.success && aceite.data.termo_versao === VERSAO_DO_TERMO;
	return emTransacao(async ({ banco }) => {
		const envio = await repositorio.travarEnvioDoLink(banco, link.id);
		if (envio?.status !== "rascunho") throw jaEnviado();
		const documentos = await repositorio.documentosDosEnvios(banco, [envio.id]);
		const campos = validarEnvio(envio.dados, documentos);
		if (!aceito) campos.termo = "Leia e aceite o termo para enviar.";
		if (Object.keys(campos).length)
			throw new ErroDominio("Confira os campos e documentos obrigatórios.", 400, { campos });
		await repositorio.enviarRascunho(banco, envio.id, VERSAO_DO_TERMO);
		return { id: envio.id, status: "pendente" as const };
	});
}
