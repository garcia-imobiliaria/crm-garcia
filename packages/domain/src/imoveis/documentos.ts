// Documentos do imóvel (PDF): ficha cadastral, termos, certidões e contratos. Quem altera é a
// gestão ou o corretor responsável; o download de contratos é só da gestão.
import { gestao } from "../acesso/acessoImoveis";
import { EQUIPE, exigirPerfil } from "../acesso/perfis";
import * as armazenamento from "../armazenamento/servico";
import { conexaoPadrao, emTransacao } from "../comum/conexao";
import { ErroDominio } from "../comum/erros";

import { TIPOS_DOC } from "./qualidadeImovel";
import * as repositorio from "./repositorio";

import type { Banco } from "@crm/database";

import type { Usuario } from "../comum/tipos";

/** Tamanho máximo de um documento. */
const LIMITE_BYTES = 10 * 1024 * 1024;

/** Documentos por imóvel. */
const LIMITE_DOCUMENTOS = 50;

/**
 * Se o usuário gerencia os documentos do imóvel: a gestão ou o corretor que o criou.
 *
 * @param usuario - Quem acessa.
 * @param criadoPor - Autor do imóvel.
 *
 * @returns `true` quando pode.
 */
const podeDocumentos = (usuario: Usuario, criadoPor: string | null) =>
	gestao(usuario) || (usuario.perfil === "corretor" && usuario.id === criadoPor);

/**
 * Anexa um PDF de até 10 MB ao imóvel (até 50 por imóvel).
 *
 * @param usuario - Quem anexa.
 * @param imovelId - Id do imóvel.
 * @param documento - Conteúdo, tipo e nome do arquivo.
 * @param documento.conteudo - Bytes recebidos.
 * @param documento.tipo - Tipo do documento (`TIPOS_DOC`).
 * @param documento.nome - Nome do arquivo, codificado como componente de URL.
 *
 * @returns O id do documento.
 */
export async function anexarDocumento(
	usuario: Usuario,
	imovelId: string,
	documento: { conteudo: unknown; tipo: unknown; nome: string | undefined },
) {
	exigirPerfil(usuario, ...EQUIPE);
	const { conteudo, tipo } = documento;
	if (
		typeof tipo !== "string" ||
		!Object.hasOwn(TIPOS_DOC, tipo) ||
		!Buffer.isBuffer(conteudo) ||
		conteudo.length > LIMITE_BYTES ||
		conteudo.subarray(0, 5).toString() !== "%PDF-"
	)
		throw new ErroDominio("Envie um PDF de até 10 MB e um tipo válido.");
	let nome: string;
	try {
		nome = decodeURIComponent(documento.nome || "Documento.pdf");
	} catch {
		throw new ErroDominio("Nome de arquivo inválido.");
	}
	const vaga = async (banco: Banco) => {
		const imovel = await repositorio.travarParaDocumentos(banco, imovelId);
		if (!imovel || !podeDocumentos(usuario, imovel.criado_por))
			throw new ErroDominio("Imóvel não encontrado ou sem acesso documental.", 404);
		if ((await repositorio.totalDocumentos(banco, imovelId)) >= LIMITE_DOCUMENTOS)
			throw new ErroDominio(`Limite de ${String(LIMITE_DOCUMENTOS)} documentos por imóvel.`, 409);
	};
	// Acesso e vaga são conferidos antes de guardar e de novo ao gravar o documento.
	await emTransacao(({ banco }) => vaga(banco));
	const objetoId = await armazenamento.guardar(conteudo, "application/pdf");
	try {
		return await emTransacao(async ({ banco }) => {
			await vaga(banco);
			return repositorio.inserirDocumento(banco, {
				imovel_id: imovelId,
				tipo,
				nome: nome.replaceAll(/[\r\n\\/]/g, "_").slice(0, 160),
				objeto_id: objetoId,
				criado_por: usuario.id,
			});
		});
	} catch (erro) {
		await armazenamento.soltar([objetoId]);
		throw erro;
	}
}

/**
 * Conteúdo de um documento para download. Contratos só para a gestão.
 *
 * @param usuario - Quem baixa.
 * @param id - Id do documento.
 *
 * @returns O nome e o conteúdo.
 */
export async function lerDocumento(usuario: Usuario, id: string) {
	const documento = await repositorio.buscarDocumento(conexaoPadrao().banco, id);
	if (!documento || !podeDocumentos(usuario, documento.dono))
		throw new ErroDominio("Documento não encontrado.", 404);
	if (documento.tipo === "contrato" && !gestao(usuario))
		throw new ErroDominio("Download de contrato restrito à gestão.", 403);
	const conteudo = await armazenamento.lerBytes(documento.objeto_id);
	if (!conteudo) throw new ErroDominio("Documento não encontrado.", 404);
	return { nome: documento.nome, conteudo };
}

/**
 * Remove um documento do imóvel e o arquivo dele.
 *
 * @param usuario - Quem remove.
 * @param id - Id do documento.
 */
export async function removerDocumento(usuario: Usuario, id: string) {
	const objetoId = await emTransacao(async ({ banco }) => {
		const documento = await repositorio.travarDonoDoDocumento(banco, id);
		if (!documento || !podeDocumentos(usuario, documento.dono))
			throw new ErroDominio("Documento não encontrado.", 404);
		await repositorio.removerDocumento(banco, id);
		return documento.objeto_id;
	});
	await armazenamento.soltarELimpar([objetoId]);
}
