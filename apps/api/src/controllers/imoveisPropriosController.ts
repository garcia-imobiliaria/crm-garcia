import type { Request, Response, NextFunction } from "express";
import { ownedPropertySettings } from "@crm/shared";
import pool from "../db/pool";
import transacao from "../db/transacao";
import { carregarProprios } from "../services/imoveisProprios";
import { ErroContrato } from "../services/validacaoContrato";
import { usuarioDe } from "./erros";

/** Read or atomically replace own-property rules; routes restrict access to management. */
export async function configurarProprios(req: Request, res: Response, next: NextFunction) {
	try {
		if (req.method === "GET")
			return res.json({ sucesso: true, dados: await carregarProprios(pool) });
		const parsed = ownedPropertySettings.safeParse(req.body);
		if (!parsed.success) throw new ErroContrato("Revise a seleção dos imóveis próprios.");
		const d = parsed.data;
		if (new Set(d.regras.map((r) => r.contato_id)).size !== d.regras.length)
			throw new ErroContrato("Proprietário repetido.");
		const resultado = await transacao(async (db) => {
			await db.query("SELECT id FROM imoveis_proprios_config WHERE id=1 FOR UPDATE");
			const atual = await carregarProprios(db);
			if (atual.versao !== d.versao)
				throw new ErroContrato("Configuração alterada por outra pessoa. Recarregue a página.", 409);
			for (const regra of d.regras) {
				if (regra.adicionado === false && (regra.todos || regra.imoveis.length))
					throw new ErroContrato(
						"Remova os imóveis próprios deste contato antes de removê-lo da lista.",
					);
				const p = atual.proprietarios.find((p) => p.id === regra.contato_id);
				if (!p) throw new ErroContrato("Proprietário não encontrado.", 404);
				if (regra.imoveis.some((id) => !p.imoveis.some((i) => i.id === id)))
					throw new ErroContrato("Selecione apenas imóveis vinculados ao proprietário.");
			}
			await db.query(
				"UPDATE imoveis_proprios_config SET regras=$1::jsonb,versao=versao+1,atualizado_por=$2,atualizado_em=now() WHERE id=1",
				[JSON.stringify(d.regras), usuarioDe(req).id],
			);
			return carregarProprios(db);
		});
		return res.json({ sucesso: true, dados: resultado });
	} catch (e) {
		if (e instanceof ErroContrato)
			return res.status(e.status).json({ sucesso: false, mensagem: e.message });
		next(e);
	}
}
