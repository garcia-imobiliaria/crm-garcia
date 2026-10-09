import type { DadosComplementares, Executor, Usuario } from "../tipos";

const uuid = (v: unknown): v is string =>
	typeof v === "string" && /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(v);
const campos: string[] = ["proprietarios", "corretores", "captador_contato_id"];

/** Valida o formato de um campo de contatos vinculados; proprietários precisam somar 100%. */
function validarCampo(k: string, valor: unknown): boolean {
	if (k === "captador_contato_id") return valor === null || uuid(valor);
	if (!Array.isArray(valor) || valor.length > 30) return false;
	const v = valor as { id?: unknown; percentual: number }[];
	const ids = v.map((x) => (k === "proprietarios" ? x?.id : x));
	if (ids.some((x) => !uuid(x)) || new Set(ids).size !== ids.length) return false;
	return (
		k !== "proprietarios" ||
		!v.length ||
		(v.every(
			(x) =>
				typeof x.percentual === "number" &&
				Number.isFinite(x.percentual) &&
				x.percentual > 0 &&
				x.percentual <= 100 &&
				Math.abs(x.percentual * 100 - Math.round(x.percentual * 100)) < 0.001,
		) &&
			Math.abs(v.reduce((n, x) => n + x.percentual, 0) - 100) < 0.001)
	);
}

/** Confere se os contatos vinculados existem e, para corretores, se estão acessíveis. */
async function validar(
	client: Executor,
	d: Partial<DadosComplementares> | null | undefined,
	usuario?: Usuario,
): Promise<string[]> {
	const ids = [
		...(d?.proprietarios ?? []).map((x) => x.id),
		...(d?.corretores ?? []),
		d?.captador_contato_id,
	].filter(Boolean);
	if (!ids.length) return [];
	const r = await client.query<{ id: string }>(
		`SELECT c.id FROM contatos c WHERE c.id=ANY($1::uuid[]) ${usuario?.perfil === "corretor" ? `AND (c.criado_por=$2 OR EXISTS(SELECT 1 FROM imovel_proprietarios ip JOIN imoveis i ON i.id=ip.imovel_id WHERE ip.contato_id=c.id AND i.criado_por=$2) OR EXISTS(SELECT 1 FROM imoveis i WHERE i.criado_por=$2 AND (i.dados_complementares->>'proprietario_id'=c.id::text OR i.dados_complementares->>'captador_contato_id'=c.id::text OR i.dados_complementares->'corretores' ? c.id::text)))` : ""}`,
		[...[ids], ...(usuario?.perfil === "corretor" ? [usuario.id] : [])],
	);
	return ids.some((id) => !r.rows.some((c) => c.id === id))
		? ["Contato vinculado não encontrado ou sem acesso."]
		: [];
}

/** Regrava os proprietários do imóvel quando o campo foi enviado. */
async function salvar(
	client: Executor,
	id: string,
	d: Partial<DadosComplementares> | null | undefined,
): Promise<void> {
	if (!d || !Object.hasOwn(d, "proprietarios")) return;
	await client.query("DELETE FROM imovel_proprietarios WHERE imovel_id=$1", [id]);
	for (const p of d.proprietarios ?? [])
		await client.query(
			"INSERT INTO imovel_proprietarios(imovel_id,contato_id,percentual) VALUES($1,$2,$3)",
			[id, p.id, p.percentual],
		);
}
export { campos, validarCampo, validar, salvar };
