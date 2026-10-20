import type { Executor } from "../tipos";
import type { OwnedPropertyData } from "@crm/shared";

/** Read explicit rules and resolve defaults by the registered owner's full name. */
export async function carregarProprios(db: Executor): Promise<OwnedPropertyData> {
	const config = (
		await db.query<{ versao: number; regras: OwnedPropertyData["regras"] }>(
			"SELECT versao,regras FROM imoveis_proprios_config WHERE id=1",
		)
	).rows[0];
	if (!config) throw new Error("Configuração de imóveis próprios ausente.");
	const rows = (
		await db.query<{
			id: string;
			nome: string;
			imoveis: OwnedPropertyData["proprietarios"][number]["imoveis"];
		}>(
			`SELECT c.id,c.nome,COALESCE(jsonb_agg(jsonb_build_object('id',i.id,'endereco',concat_ws(', ',nullif(i.logradouro,''),nullif(i.numero,''),nullif(i.complemento,''),nullif(i.bairro,''),nullif(i.cidade,''),nullif(i.estado,'')),
 'foto',(SELECT f.url FROM imovel_fotos f WHERE f.imovel_id=i.id ORDER BY f.is_capa DESC,f.ordem,f.id LIMIT 1),
 'inquilinos',COALESCE((SELECT jsonb_agg(parte->>'nome') FROM contratos ct CROSS JOIN LATERAL jsonb_array_elements(COALESCE(ct.dados->'locatarios','[]'::jsonb)) parte WHERE ct.imovel_id=i.id AND ct.excluido_em IS NULL AND ct.dados->>'modalidade' IN ('locacao','temporada')),'[]'::jsonb)) ORDER BY i.logradouro) FILTER(WHERE i.id IS NOT NULL),'[]'::jsonb) imoveis FROM contatos c LEFT JOIN imovel_proprietarios p ON p.contato_id=c.id LEFT JOIN imoveis i ON i.id=p.imovel_id GROUP BY c.id,c.nome ORDER BY c.nome`,
		)
	).rows;
	return {
		...config,
		proprietarios: rows.map((c) => ({
			...c,
			padrao: [
				"nivaldo garcia neto",
				"garcia negocios imobiliarios ltda",
				"garcia negocios imobiliarios",
				"garcia imoveis",
			].includes(
				c.nome
					.normalize("NFD")
					.replace(/[\u0300-\u036f]/g, "")
					.toLowerCase()
					.replace(/[.,]/g, "")
					.replace(/\s+/g, " ")
					.trim(),
			),
		})),
	};
}

/** Resolve selected properties without modifying contracts or their immutable versions. */
export function idsProprios(d: OwnedPropertyData): Set<string> {
	const ids = new Set<string>();
	for (const p of d.proprietarios) {
		const regra = d.regras.find((r) => r.contato_id === p.id);
		if (regra?.adicionado === false) continue;
		for (const i of p.imoveis)
			if (regra ? regra.todos || regra.imoveis.includes(i.id) : p.padrao) ids.add(i.id);
	}
	return ids;
}
