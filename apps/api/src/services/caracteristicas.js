const TIPOS_BASE = ["apartamento", "casa", "terreno", "sala_comercial", "galpao", "rural"];
const GRUPOS = {
	residencial: [
		"apartamento",
		"apartamento duplex",
		"duplex",
		"casa",
		"casa condominio",
		"casa de condominio",
		"casa em condominio",
		"flat",
		"kitnet",
		"kitnet conjugado",
		"cobertura",
		"sobrado",
	],
	comercial: ["sala comercial", "galpao", "loja", "ponto comercial", "predio comercial"],
	terreno: ["terreno", "lote"],
	rural: ["rural", "chacara", "sitio", "fazenda"],
};
function grupoTipo(tipo) {
	const chave = String(tipo || "")
		.normalize("NFD")
		.replace(/[\u0300-\u036f]/g, "")
		.toLowerCase()
		.replace(/[_/]/g, " ")
		.replace(/\s+/g, " ")
		.trim();
	return Object.keys(GRUPOS).find((grupo) => GRUPOS[grupo].includes(chave)) || null;
}

async function buscarCaracteristicas(client, imovelId) {
	const { rows } = await client.query(
		`SELECT c.* FROM caracteristicas c JOIN imovel_caracteristicas ic ON ic.caracteristica_codigo = c.codigo WHERE ic.imovel_id = $1 ORDER BY c.ordem, c.codigo`,
		[imovelId],
	);
	return rows;
}

async function validarCaracteristicas(client, codigos, imovel, anteriores = []) {
	if (!codigos.length) return [];
	const { rows } = await client.query(
		"SELECT * FROM caracteristicas WHERE codigo = ANY($1::text[])",
		[codigos],
	);
	const grupo = grupoTipo(imovel.tipo_imovel);
	const uso = imovel.dados_complementares?.uso;
	const grupos = ["terreno", "rural"].includes(grupo)
		? [grupo]
		: uso === "residencial_comercial"
			? ["residencial", "comercial"]
			: uso
				? [uso]
				: [grupo];
	const erros = [];
	for (const codigo of codigos) {
		const caracteristica = rows.find((c) => c.codigo === codigo);
		if (!caracteristica) {
			erros.push(`Característica desconhecida: ${codigo}.`);
			continue;
		}
		if (!caracteristica.ativo && !anteriores.includes(codigo))
			erros.push(`${caracteristica.nome} não está disponível para novas seleções.`);
		if (caracteristica.categoria === "condominio" && !areaComum(imovel.tipo_imovel))
			erros.push(
				`${caracteristica.nome} não se aplica ao tipo informado. Revise a seleção ou o tipo.`,
			);
		if (
			grupo &&
			caracteristica.grupos_tipo.length &&
			!grupos.some((g) => caracteristica.grupos_tipo.includes(g))
		)
			erros.push(
				`${caracteristica.nome} não se aplica ao tipo informado. Revise a seleção ou o tipo do imóvel.`,
			);
	}
	return erros;
}

async function salvarCaracteristicas(client, imovelId, codigos) {
	// Só altera associações quando o cliente envia explicitamente o conjunto.
	await client.query(
		"DELETE FROM imovel_caracteristicas WHERE imovel_id = $1 AND NOT (caracteristica_codigo = ANY($2::text[]))",
		[imovelId, codigos],
	);
	if (codigos.length)
		await client.query(
			"INSERT INTO imovel_caracteristicas (imovel_id, caracteristica_codigo) SELECT $1, unnest($2::text[]) ON CONFLICT DO NOTHING",
			[imovelId, codigos],
		);
}
function areaComum(tipo) {
	return /apart|flat|kitnet|cobertura|condom|sala|loja|comercial/i.test(String(tipo || ""));
}
module.exports = {
	areaComum,
	TIPOS_BASE,
	grupoTipo,
	buscarCaracteristicas,
	validarCaracteristicas,
	salvarCaracteristicas,
};
