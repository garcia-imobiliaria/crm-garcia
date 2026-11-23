/** Só agrupamos negócios quando o cadastro comprova a identidade do imóvel. */
export function chaveLocal(item: { id?: string }) {
	const origem = (item as { imovel_id?: unknown }).imovel_id;
	return typeof origem === "string" ? origem : (item.id ?? "");
}

/** Mantém só o negócio mais recente de cada imóvel. */
export function recentesPorLocal<T extends { id?: string }>(itens: T[]) {
	const vistos = new Set<string>();
	return itens.filter((item) => {
		const chave = chaveLocal(item);
		if (vistos.has(chave)) return false;
		vistos.add(chave);
		return true;
	});
}
