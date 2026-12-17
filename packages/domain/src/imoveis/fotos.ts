// Galeria do imóvel: envio, título, ordem e remoção de fotos, e a leitura das fotos guardadas no
// armazenamento. A primeira foto da galeria é a capa.
import { podeVerEvento } from "../acesso/acessoArquivo";
import { gestao, podeVer } from "../acesso/acessoImoveis";
import { EQUIPE, exigirPerfil } from "../acesso/perfis";
import { prepararFoto, tipoDaImagem } from "../armazenamento/conteudo";
import * as armazenamento from "../armazenamento/servico";
import * as arquivoRepositorio from "../arquivo/repositorio";
import { conexaoPadrao, emTransacao } from "../comum/conexao";
import { ErroDominio } from "../comum/erros";

import * as repositorio from "./repositorio";

import type { Banco } from "@crm/database";

import type { Usuario } from "../comum/tipos";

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
 * Confere, com o imóvel travado, se a galeria aceita mais uma foto.
 *
 * @param banco - Transação em curso.
 * @param usuario - Quem envia.
 * @param imovelId - Id do imóvel.
 *
 * @returns As fotos atuais.
 */
async function vagaNaGaleria(banco: Banco, usuario: Usuario, imovelId: string) {
	await autorizar(banco, usuario, imovelId);
	const fotos = await repositorio.fotosDoImovel(banco, imovelId);
	if (fotos.length >= LIMITE_FOTOS)
		throw new ErroDominio(`O limite é de ${String(LIMITE_FOTOS)} fotos por imóvel.`, 409);
	return fotos;
}

/**
 * Grava uma foto enviada no fim da galeria (a primeira vira a capa). A permissão e a vaga são
 * conferidas antes de guardar e de novo ao gravar a foto; o objeto é solto se a foto não entrar.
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
	exigirPerfil(usuario, ...EQUIPE, "marketing");
	const tipo = tipoDaImagem(foto.conteudo, foto.mime);
	if (!tipo || !(foto.conteudo instanceof Uint8Array))
		throw new ErroDominio("Envie uma imagem JPEG, PNG ou WebP válida de até 10 MB.");
	await emTransacao(({ banco }) => vagaNaGaleria(banco, usuario, imovelId));
	let preparada;
	try {
		preparada = await prepararFoto(foto.conteudo, tipo);
	} catch (erro) {
		// O cabeçalho passou pela conferência, mas a imagem não decodifica.
		throw new ErroDominio("A imagem está corrompida. Envie outro arquivo.", 400, { cause: erro });
	}
	const objetoId = await armazenamento.guardar(preparada.bytes, preparada.tipo);
	try {
		return await emTransacao(async ({ banco }) => {
			const fotos = await vagaNaGaleria(banco, usuario, imovelId);
			await repositorio.inserirFoto(banco, {
				imovel_id: imovelId,
				objeto_id: objetoId,
				ordem: Math.max(-1, ...fotos.map((atual) => atual.ordem)) + 1,
				is_capa: fotos.length === 0,
			});
			return repositorio.fotosDoImovel(banco, imovelId);
		});
	} catch (erro) {
		await armazenamento.soltar([objetoId]);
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
	exigirPerfil(usuario, ...EQUIPE, "marketing");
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
	exigirPerfil(usuario, ...EQUIPE, "marketing");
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
 * Remove fotos da galeria, reordena as restantes e solta os objetos que ficaram sem uso.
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
	const { restantes, objetos } = await emTransacao(async ({ banco }) => {
		await autorizar(banco, usuario, imovelId);
		const atuais = await repositorio.fotosDoImovel(banco, imovelId);
		if (ids.some((id) => !atuais.some((foto) => foto.id === id))) throw mudou;
		const usados = await repositorio.objetosDasFotos(banco, imovelId, ids);
		await repositorio.removerFotos(banco, imovelId, ids);
		const ficam = atuais.filter((foto) => !ids.includes(foto.id)).map((foto) => foto.id);
		await repositorio.ordenarFotos(banco, imovelId, ficam);
		return { restantes: await repositorio.fotosDoImovel(banco, imovelId), objetos: usados };
	});
	await armazenamento.soltarELimpar(objetos);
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
	exigirPerfil(usuario, ...EQUIPE, "marketing");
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
	exigirPerfil(usuario, ...EQUIPE, "marketing");
	if (!listaDeIds(ids, 1)) throw new ErroDominio("Selecione as fotos sem repetições.");
	return removerDaGaleria(
		usuario,
		imovelId,
		ids,
		new ErroDominio("A galeria mudou. Atualize antes de remover.", 409),
	);
}

/**
 * Foto guardada, para quem pode ver um imóvel cuja galeria a usa ou um registro do Arquivo que a
 * guarda. Para os demais, a foto não existe.
 *
 * @param usuario - Quem pede.
 * @param objetoId - Id do objeto.
 *
 * @returns Tipo, tamanho e o fluxo dos bytes.
 */
export async function abrirFoto(usuario: Usuario, objetoId: string) {
	const naoEncontrada = new ErroDominio("Foto não encontrada.", 404);
	if (!UUID.test(objetoId)) throw naoEncontrada;
	const { banco } = conexaoPadrao();
	const imoveis = await repositorio.imoveisDoObjeto(banco, objetoId);
	const visivel =
		imoveis.some((imovel) => podeVer(usuario, imovel)) ||
		(await arquivoRepositorio.eventosDoObjeto(banco, objetoId)).some((evento) =>
			podeVerEvento(usuario, evento),
		);
	const foto = visivel ? await armazenamento.abrir(objetoId) : undefined;
	if (!foto) throw naoEncontrada;
	return foto;
}
