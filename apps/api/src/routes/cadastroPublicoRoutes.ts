// Rotas públicas da ficha cadastral (`/publico/cadastros`): quem tem o link não tem conta. Cada
// rota passa por um limite por IP e por token; o envio de arquivos tem ainda um limite próprio.
import express from "express";

import { REGISTRATION_DOCUMENT_FORMATS, REGISTRATION_DOCUMENT_MAX_BYTES } from "@crm/shared";

import * as cadastro from "../controllers/cadastroPublicoController";
import criarLimitador from "../middlewares/limitarLogin";

import type { Request } from "express";

/** Pedidos por IP, em 15 minutos, em todas as rotas públicas da ficha. */
const PEDIDOS_POR_IP = 300;

/** Pedidos por link, em 15 minutos: abrir, salvar o rascunho, anexar e enviar. */
const PEDIDOS_POR_LINK = 120;

/** Arquivos por link em uma hora (a ficha tem no máximo 7 documentos, com algumas trocas). */
const ARQUIVOS_POR_LINK = 40;

const QUINZE_MINUTOS = 15 * 60 * 1000;
const UMA_HORA = 60 * 60 * 1000;

/**
 * Token do endereço, limitado em tamanho para não inflar a memória do limite com chaves absurdas.
 *
 * @param req - Requisição com `:token` na rota.
 *
 * @returns A chave do limite por link.
 */
const tokenDe = (req: Request) => `token:${String(req.params.token).slice(0, 64)}`;

/**
 * Rotas públicas da ficha cadastral, com limite por IP e por link.
 *
 * @returns O roteador, para montar em `/publico/cadastros`.
 */
export default function rotasPublicasCadastro() {
	const router = express.Router();
	router.use((req, res, next) => {
		res.set("Cache-Control", "no-store");
		next();
	});
	router.use(
		criarLimitador({
			max: PEDIDOS_POR_IP,
			janela: QUINZE_MINUTOS,
			mensagem: "Muitas requisições. Aguarde alguns minutos e tente de novo.",
		}),
	);
	router.use(
		"/:token",
		criarLimitador({
			max: PEDIDOS_POR_LINK,
			janela: QUINZE_MINUTOS,
			chave: tokenDe,
			mensagem: "Muitas requisições neste link. Aguarde alguns minutos e tente de novo.",
		}),
	);
	router.get("/:token", cadastro.abrir);
	router.put("/:token", cadastro.salvarRascunho);
	router.post(
		"/:token/documentos/:pessoa/:tipo",
		criarLimitador({
			max: ARQUIVOS_POR_LINK,
			janela: UMA_HORA,
			chave: tokenDe,
			mensagem: "Muitos arquivos enviados neste link. Tente de novo mais tarde.",
		}),
		express.raw({
			type: [...REGISTRATION_DOCUMENT_FORMATS],
			limit: REGISTRATION_DOCUMENT_MAX_BYTES,
		}),
		cadastro.anexarDocumento,
	);
	router.post("/:token/enviar", cadastro.enviar);
	return router;
}
