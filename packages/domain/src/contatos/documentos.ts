// Documentos e foto do contato. Cada operação trava o contato (limite de documentos e foto
// serializados) e entra no histórico.
import {
	CONTACT_DOCUMENT_KINDS,
	CONTACT_DOCUMENT_MAX_BYTES,
	CONTACT_DOCUMENTS_MAX,
	CONTACT_PHOTO_MAX_BYTES,
} from "@crm/shared";

import { EQUIPE, exigirPerfil } from "../acesso/perfis";
import { extensaoImagem } from "../armazenamento/conteudo";
import * as armazenamento from "../armazenamento/servico";
import { emTransacao } from "../comum/conexao";
import { ErroDominio } from "../comum/erros";

import * as repositorio from "./repositorio";

import type { Banco } from "@crm/database";

import type { Usuario } from "../comum/tipos";

const UUID = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

/**
 * Erro único para contato sem acesso e documento inexistente: não revela qual dos dois.
 *
 * @returns O erro 404.
 */
const naoEncontrado = () => new ErroDominio("Contato ou documento não encontrado.", 404);

/**
 * PDF íntegro o bastante para ser aceito: cabeçalho `%PDF-`, marcador final e até 10 MB.
 *
 * @param conteudo - Corpo recebido.
 *
 * @returns Verdadeiro para um PDF aceitável.
 */
function pdfValido(conteudo: unknown): conteudo is Buffer {
	return (
		Buffer.isBuffer(conteudo) &&
		conteudo.length >= 12 &&
		conteudo.length <= CONTACT_DOCUMENT_MAX_BYTES &&
		conteudo.subarray(0, 5).toString() === "%PDF-" &&
		conteudo.subarray(-1024).toString().includes("%%EOF")
	);
}

/**
 * Executa `executar` numa transação com o contato travado, ou recusa sem revelar se ele existe.
 *
 * @param usuario - Usuário autenticado.
 * @param id - Id do contato.
 * @param executar - Trabalho a fazer com o contato travado.
 *
 * @returns O que `executar` devolve.
 */
function comContatoTravado<T>(
	usuario: Usuario,
	id: string,
	executar: (banco: Banco) => Promise<T>,
): Promise<T> {
	return emTransacao(async ({ banco }) => {
		if (!(await repositorio.travarAcessivel(banco, usuario, id))) throw naoEncontrado();
		return executar(banco);
	});
}

/**
 * Documentos do contato, sem o conteúdo.
 *
 * @param usuario - Usuário autenticado.
 * @param id - Id do contato.
 *
 * @returns Os metadados.
 */
export function listarDocumentos(usuario: Usuario, id: string) {
	exigirPerfil(usuario, ...EQUIPE);
	return comContatoTravado(usuario, id, (banco) => repositorio.listarDocumentos(banco, id));
}

/**
 * Anexa um PDF ou imagem (até 10 MB, 50 por contato).
 *
 * @param usuario - Usuário autenticado.
 * @param id - Id do contato.
 * @param arquivo - Arquivo recebido.
 * @param arquivo.mime - Tipo declarado.
 * @param arquivo.conteudo - Bytes recebidos.
 * @param arquivo.nome - Nome, ainda codificado como componente de URL.
 * @param arquivo.tipo - Categoria do documento.
 *
 * @returns Os metadados do documento.
 */
export async function anexarDocumento(
	usuario: Usuario,
	id: string,
	arquivo: { mime: string; conteudo: unknown; nome: string | undefined; tipo: unknown },
) {
	exigirPerfil(usuario, ...EQUIPE);
	const { mime, conteudo, tipo } = arquivo;
	const valido =
		mime === "application/pdf" ? pdfValido(conteudo) : extensaoImagem(conteudo, mime) !== null;
	if (!valido || !Buffer.isBuffer(conteudo))
		throw new ErroDominio("Envie PDF, JPEG, PNG ou WebP válido, até 10 MB.");
	let nome: string;
	try {
		nome = decodeURIComponent(arquivo.nome ?? "");
	} catch {
		throw new ErroDominio("Nome de arquivo inválido.");
	}
	const categoria = CONTACT_DOCUMENT_KINDS.find((tipoDocumento) => tipoDocumento === tipo);
	if (!nome.trim() || nome.length > 160 || /[\\/\p{Cc}]/u.test(nome) || !categoria)
		throw new ErroDominio("Informe uma categoria e um nome de arquivo válido.");
	const vaga = async (banco: Banco) => {
		if ((await repositorio.contarDocumentos(banco, id)) >= CONTACT_DOCUMENTS_MAX)
			throw new ErroDominio(
				`Limite de ${String(CONTACT_DOCUMENTS_MAX)} documentos por contato.`,
				409,
			);
	};
	// Acesso e vaga são conferidos antes de guardar e de novo ao gravar o documento.
	await comContatoTravado(usuario, id, vaga);
	const objetoId = await armazenamento.guardar(conteudo, mime);
	try {
		return await comContatoTravado(usuario, id, async (banco) => {
			await vaga(banco);
			const documento = await repositorio.inserirDocumento(banco, {
				contato_id: id,
				nome: nome.trim(),
				tipo: categoria,
				mime,
				objeto_id: objetoId,
				criado_por: usuario.id,
			});
			await repositorio.anotarHistorico(
				banco,
				[id],
				`Documento anexado: ${documento.tipo} · ${documento.id}`,
				usuario.id,
			);
			return documento;
		});
	} catch (erro) {
		await armazenamento.soltar([objetoId]);
		throw erro;
	}
}

/**
 * Conteúdo de um documento; cada consulta entra no histórico.
 *
 * @param usuario - Usuário autenticado.
 * @param id - Id do contato.
 * @param documentoId - Id do documento.
 *
 * @returns Nome, tipo e bytes.
 */
export async function lerDocumento(usuario: Usuario, id: string, documentoId: string) {
	exigirPerfil(usuario, ...EQUIPE);
	if (!UUID.test(documentoId)) throw naoEncontrado();
	const documento = await comContatoTravado(usuario, id, async (banco) => {
		const encontrado = await repositorio.lerDocumento(banco, id, documentoId);
		if (!encontrado) throw naoEncontrado();
		await repositorio.anotarHistorico(
			banco,
			[id],
			`Documento consultado: ${documentoId}`,
			usuario.id,
		);
		return encontrado;
	});
	const conteudo = await armazenamento.lerBytes(documento.objeto_id);
	if (!conteudo) throw naoEncontrado();
	return { nome: documento.nome, mime: documento.mime, conteudo };
}

/**
 * Exclui um documento e registra no histórico.
 *
 * @param usuario - Usuário autenticado.
 * @param id - Id do contato.
 * @param documentoId - Id do documento.
 */
export async function removerDocumento(usuario: Usuario, id: string, documentoId: string) {
	exigirPerfil(usuario, ...EQUIPE);
	if (!UUID.test(documentoId)) throw naoEncontrado();
	const objetoId = await comContatoTravado(usuario, id, async (banco) => {
		const removido = await repositorio.removerDocumento(banco, id, documentoId);
		if (!removido) throw naoEncontrado();
		await repositorio.anotarHistorico(
			banco,
			[id],
			`Documento excluído: ${documentoId}`,
			usuario.id,
		);
		return removido;
	});
	await armazenamento.soltarELimpar([objetoId]);
}

/**
 * Foto do contato.
 *
 * @param usuario - Usuário autenticado.
 * @param id - Id do contato.
 *
 * @returns Tipo e bytes.
 */
export async function lerFoto(usuario: Usuario, id: string) {
	exigirPerfil(usuario, ...EQUIPE);
	const foto = await comContatoTravado(usuario, id, (banco) => repositorio.lerFoto(banco, id));
	const conteudo = foto && (await armazenamento.lerBytes(foto.objeto_id));
	if (!foto || !conteudo) throw naoEncontrado();
	return { mime: foto.mime, conteudo };
}

/**
 * Grava ou troca a foto (JPEG, PNG ou WebP até 2 MB).
 *
 * @param usuario - Usuário autenticado.
 * @param id - Id do contato.
 * @param foto - Foto recebida.
 * @param foto.mime - Tipo declarado.
 * @param foto.conteudo - Bytes recebidos.
 */
export async function gravarFoto(
	usuario: Usuario,
	id: string,
	foto: { mime: string; conteudo: unknown },
) {
	exigirPerfil(usuario, ...EQUIPE);
	const { mime, conteudo } = foto;
	if (
		!Buffer.isBuffer(conteudo) ||
		conteudo.length > CONTACT_PHOTO_MAX_BYTES ||
		!extensaoImagem(conteudo, mime)
	)
		throw new ErroDominio("Envie JPEG, PNG ou WebP de até 2 MB.");
	// O acesso é conferido antes de guardar e de novo ao trocar a foto.
	if (!(await emTransacao(({ banco }) => repositorio.travarAcessivel(banco, usuario, id))))
		throw naoEncontrado();
	const objetoId = await armazenamento.guardar(conteudo, mime);
	let anterior: string | undefined;
	try {
		anterior = await comContatoTravado(usuario, id, async (banco) => {
			const substituida = await repositorio.gravarFoto(banco, {
				contato_id: id,
				mime,
				objeto_id: objetoId,
			});
			await repositorio.anotarHistorico(banco, [id], "Foto do contato atualizada", usuario.id);
			return substituida;
		});
	} catch (erro) {
		await armazenamento.soltar([objetoId]);
		throw erro;
	}
	if (anterior) await armazenamento.soltarELimpar([anterior]);
}

/**
 * Remove a foto do contato.
 *
 * @param usuario - Usuário autenticado.
 * @param id - Id do contato.
 */
export async function removerFoto(usuario: Usuario, id: string) {
	exigirPerfil(usuario, ...EQUIPE);
	const objetoId = await comContatoTravado(usuario, id, async (banco) => {
		const removida = await repositorio.removerFoto(banco, id);
		await repositorio.anotarHistorico(banco, [id], "Foto do contato removida", usuario.id);
		return removida;
	});
	if (objetoId) await armazenamento.soltarELimpar([objetoId]);
}

/**
 * Grava a foto de um contato importado, só se ele ainda não tem foto (a importação não troca
 * fotos). O tipo e o tamanho já foram conferidos por quem importa.
 *
 * @param contatoId - Id do contato.
 * @param foto - Foto baixada.
 * @param foto.mime - Tipo da imagem.
 * @param foto.conteudo - Bytes da imagem.
 *
 * @returns `true` se a foto foi gravada; `false` se o contato já tinha uma.
 */
export async function gravarFotoImportada(
	contatoId: string,
	foto: { mime: string; conteudo: Uint8Array },
): Promise<boolean> {
	const objetoId = await armazenamento.guardar(foto.conteudo, foto.mime);
	try {
		const gravada = await emTransacao(({ banco }) =>
			repositorio.gravarFotoSeAusente(banco, {
				contato_id: contatoId,
				mime: foto.mime,
				objeto_id: objetoId,
			}),
		);
		if (!gravada) await armazenamento.soltar([objetoId]);
		return gravada;
	} catch (erro) {
		await armazenamento.soltar([objetoId]);
		throw erro;
	}
}
