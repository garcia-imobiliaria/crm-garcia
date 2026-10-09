async function caracteristicas(client, codigos) {
	if (!codigos.length) return [];
	return (
		await client.query(
			"SELECT codigo,nome,categoria,grupo FROM caracteristicas WHERE codigo=ANY($1::text[]) ORDER BY ordem,codigo",
			[codigos],
		)
	).rows;
}
module.exports = { caracteristicas };
