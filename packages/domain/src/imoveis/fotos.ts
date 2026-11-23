// Galeria do imóvel: envio, título, ordem e remoção de fotos, e a leitura das fotos guardadas no
// disco. A primeira foto da galeria é a capa.
import path from "node:path";

import { gestao, podeVer } from "../acesso/acessoImoveis";
import * as arquivos from "../armazenamento/arquivosLocais";
import { conexaoPadrao, emTransacao } from "../comum/conexao";
import { ErroDominio } from "../comum/erros";

import * as repositorio from "./repositorio";

import type { Banco } from "@crm/database";

import type { Usuario } from "../comum/tipos";

/** Prefixo das URLs das fotos guardadas no disco. */
const PREFIXO = "/api/arquivos/";

/** Fotos por imóvel. */
const LIMITE_FOTOS = 60;

const UUID = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

/**
 * Se a lista é de ids de fotos, sem repetições.
 *
 * @param ids - Valor recebido.
 * @param minimo - Quantidade mínima.
 *
 * @returns `true` para uma lista válida.
 */
const listaDeIds = (ids: unknown, minimo: number): ids is string[] =>
	Array.isArray(ids) &&
	ids.length >= minimo &&
	ids.length <= 1000 &&
	ids.every((id) => typeof id === "string" && UUID.test(id)) &&
	new Set(ids).size === ids.length;

/**
 * Trava o imóvel e confere se o usuário altera a galeria: o responsável pelo cadastro, a gestão
 * ou o marketing.
 *
 * @param banco - Transação em curso.
 * @param usuario - Quem altera.
 * @param imovelId - Id do imóvel.
 */
async function autorizar(banco: Banco, usuario: Usuario, imovelId: string) {
	const imovel = await repositorio.travarParaGaleria(banco, imovelId);
	if (!imovel) throw new ErroDominio("Imóvel não encontrado.", 404);
	if (!gestao(usuario) && usuario.perfil !== "marketing" && imovel.criado_por !== usuario.id)
		throw new ErroDominio(
			"Apenas o responsável pelo cadastro ou a gestão pode alterar estas fotos.",
			403,
		);
}

/**
 * Apaga do disco os arquivos de fotos que saíram da galeria. Uma falha não desfaz a operação:
 * o arquivo fica para limpeza.
 *
 * @param urls - URLs removidas.
 */
async function apagarArquivos(urls: string[]) {
	for (const url of urls.filter((endereco) => endereco.startsWith(PREFIXO)))
		try {
			await arquivos.remover(url.slice(PREFIXO.length));
		} catch {
			console.error("Foto removida da galeria; arquivo pendente de limpeza.");
		}
}

/**
 * Grava uma foto enviada no fim da galeria (a primeira vira a capa). O arquivo é apagado se a
 * operação não se completar.
 *
 * @param usuario - Quem envia.
 * @param imovelId - Id do imóvel.
 * @param foto - Conteúdo e tipo declarado.
 * @param foto.conteudo - Bytes recebidos.
 * @param foto.mime - Tipo MIME declarado.
 *
 * @returns A galeria atualizada.
 */
export async function enviarFoto(
	usuario: Usuario,
	imovelId: string,
	foto: { conteudo: unknown; mime: string },
) {
	const extensao = arquivos.extensaoImagem(foto.conteudo, foto.mime);
	if (!extensao || !Buffer.isBuffer(foto.conteudo))
		throw new ErroDominio("Envie uma imagem JPEG, PNG ou WebP válida de até 10 MB.");
	const conteudo = foto.conteudo;
	let nome: string | undefined;
	try {
		return await emTransacao(async ({ banco }) => {
			await autorizar(banco, usuario, imovelId);
			const fotos = await repositorio.fotosDoImovel(banco, imovelId);
			if (fotos.length >= LIMITE_FOTOS)
				throw new ErroDominio(`O limite é de ${String(LIMITE_FOTOS)} fotos por imóvel.`, 409);
			nome = await arquivos.salvar(conteudo, extensao);
			await repositorio.inserirFoto(banco, {
				imovel_id: imovelId,
				url: PREFIXO + nome,
				ordem: Math.max(-1, ...fotos.map((atual) => atual.ordem)) + 1,
				is_capa: fotos.length === 0,
			});
			return repositorio.fotosDoImovel(banco, imovelId);
		});
	} catch (erro) {
		if (nome) await apagarArquivos([PREFIXO + nome]);
		throw erro;
	}
}

/**
 * Reordena a galeria; a primeira foto vira a capa. A lista precisa ter exatamente as fotos
 * atuais.
 *
 * @param usuario - Quem reordena.
 * @param imovelId - Id do imóvel.
 * @param ids - Ids das fotos na nova ordem.
 *
 * @returns A galeria reordenada.
 */
export async function ordenarFotos(usuario: Usuario, imovelId: string, ids: unknown) {
	if (!listaDeIds(ids, 0)) throw new ErroDominio("Informe a lista de fotos sem repetições.");
	return emTransacao(async ({ banco }) => {
		await autorizar(banco, usuario, imovelId);
		const atuais = await repositorio.fotosDoImovel(banco, imovelId);
		if (atuais.length !== ids.length || atuais.some((foto) => !ids.includes(foto.id)))
			throw new ErroDominio("A galeria mudou. Atualize a página e tente novamente.", 409);
		await repositorio.ordenarFotos(banco, imovelId, ids);
		return repositorio.fotosDoImovel(banco, imovelId);
	});
}

/**
 * Altera o título de uma foto.
 *
 * @param usuario - Quem altera.
 * @param imovelId - Id do imóvel.
 * @param fotoId - Id da foto.
 * @param titulo - Título novo (até 160 caracteres; vazio limpa).
 *
 * @returns A galeria atualizada.
 */
export async function renomearFoto(
	usuario: Usuario,
	imovelId: string,
	fotoId: string,
	titulo: unknown,
) {
	if (!UUID.test(fotoId) || typeof titulo !== "string" || titulo.length > 160)
		throw new ErroDominio("Informe um título de até 160 caracteres.");
	return emTransacao(async ({ banco }) => {
		await autorizar(banco, usuario, imovelId);
		if (!(await repositorio.renomearFoto(banco, imovelId, fotoId, titulo.trim() || null)))
			throw new ErroDominio("Foto não encontrada.", 404);
		return repositorio.fotosDoImovel(banco, imovelId);
	});
}

/**
 * Remove fotos da galeria, reordena as restantes e apaga os arquivos do disco.
 *
 * @param usuario - Quem remove.
 * @param imovelId - Id do imóvel.
 * @param ids - Ids das fotos; todas precisam estar na galeria.
 * @param mudou - Mensagem quando alguma foto já não está na galeria.
 *
 * @returns A galeria restante.
 */
async function removerDaGaleria(
	usuario: Usuario,
	imovelId: string,
	ids: string[],
	mudou: ErroDominio,
) {
	const { restantes, removidas } = await emTransacao(async ({ banco }) => {
		await autorizar(banco, usuario, imovelId);
		const atuais = await repositorio.fotosDoImovel(banco, imovelId);
		if (ids.some((id) => !atuais.some((foto) => foto.id === id))) throw mudou;
		await repositorio.removerFotos(banco, imovelId, ids);
		const ficam = atuais.filter((foto) => !ids.includes(foto.id)).map((foto) => foto.id);
		await repositorio.ordenarFotos(banco, imovelId, ficam);
		return {
			restantes: await repositorio.fotosDoImovel(banco, imovelId),
			removidas: atuais.filter((foto) => ids.includes(foto.id)).map((foto) => foto.url),
		};
	});
	await apagarArquivos(removidas);
	return restantes;
}

/**
 * Remove uma foto e reordena as restantes.
 *
 * @param usuario - Quem remove.
 * @param imovelId - Id do imóvel.
 * @param fotoId - Id da foto.
 *
 * @returns A galeria restante.
 */
export async function removerFoto(usuario: Usuario, imovelId: string, fotoId: string) {
	if (!UUID.test(fotoId)) throw new ErroDominio("Foto inválida.");
	return removerDaGaleria(
		usuario,
		imovelId,
		[fotoId],
		new ErroDominio("Foto não encontrada.", 404),
	);
}

/**
 * Remove várias fotos de uma vez e reordena as restantes.
 *
 * @param usuario - Quem remove.
 * @param imovelId - Id do imóvel.
 * @param ids - Ids das fotos.
 *
 * @returns A galeria restante.
 */
export async function removerFotos(usuario: Usuario, imovelId: string, ids: unknown) {
	if (!listaDeIds(ids, 1)) throw new ErroDominio("Selecione as fotos sem repetições.");
	return removerDaGaleria(
		usuario,
		imovelId,
		ids,
		new ErroDominio("A galeria mudou. Atualize antes de remover.", 409),
	);
}

/**
 * Caminho no disco de uma foto local, para quem pode ver o imóvel dono dela. Só serve arquivos
 * ainda ligados a uma foto; nunca expõe a pasta inteira.
 *
 * @param usuario - Quem pede.
 * @param nome - Nome do arquivo.
 *
 * @returns O caminho do arquivo.
 */
export async function arquivoDaFoto(usuario: Usuario, nome: string) {
	const naoEncontrado = new ErroDominio("Arquivo não encontrado.", 404);
	if (!arquivos.nomeValido(nome)) throw naoEncontrado;
	const imovel = await repositorio.imovelDaFoto(conexaoPadrao().banco, PREFIXO + nome);
	if (!imovel || !podeVer(usuario, imovel)) throw naoEncontrado;
	return path.join(arquivos.raiz(), nome);
}
