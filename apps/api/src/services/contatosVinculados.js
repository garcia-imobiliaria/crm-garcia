const uuid = (v) => typeof v === "string" && /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(v);
const campos = ["proprietarios", "corretores", "captador_contato_id"];
function validarCampo(k, v) {
	if (k === "captador_contato_id") return v === null || uuid(v);
	if (!Array.isArray(v) || v.length > 30) return false;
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
async function validar(client, d, usuario) {
	const ids = [
		...(d?.proprietarios || []).map((x) => x.id),
		...(d?.corretores || []),
		d?.captador_contato_id,
	].filter(Boolean);
	if (!ids.length) return [];
	const r = await client.query(
		`SELECT c.id FROM contatos c WHERE c.id=ANY($1::uuid[]) ${usuario?.perfil === "corretor" ? `AND (c.criado_por=$2 OR EXISTS(SELECT 1 FROM imovel_proprietarios ip JOIN imoveis i ON i.id=ip.imovel_id WHERE ip.contato_id=c.id AND i.criado_por=$2) OR EXISTS(SELECT 1 FROM imoveis i WHERE i.criado_por=$2 AND (i.dados_complementares->>'proprietario_id'=c.id::text OR i.dados_complementares->>'captador_contato_id'=c.id::text OR i.dados_complementares->'corretores' ? c.id::text)))` : ""}`,
		[...[ids], ...(usuario?.perfil === "corretor" ? [usuario.id] : [])],
	);
	return ids.some((id) => !r.rows.some((c) => c.id === id))
		? ["Contato vinculado não encontrado ou sem acesso."]
		: [];
}
async function salvar(client, id, d) {
	if (!d || !Object.hasOwn(d, "proprietarios")) return;
	await client.query("DELETE FROM imovel_proprietarios WHERE imovel_id=$1", [id]);
	for (const p of d.proprietarios)
		await client.query(
			"INSERT INTO imovel_proprietarios(imovel_id,contato_id,percentual) VALUES($1,$2,$3)",
			[id, p.id, p.percentual],
		);
}
module.exports = { campos, validarCampo, validar, salvar };
