import fs from "node:fs";
import path from "node:path";

import pool from "../src/db/pool";

interface Imovel {
	id: number;
	codigo_referencia: string;
	logradouro: string | null;
	numero: string | null;
	bairro: string | null;
	cidade: string | null;
	estado: string | null;
	cep: string | null;
	latitude: number | null;
	longitude: number | null;
	atualizado_em: Date;
}

interface ItemRelatorio {
	id: number;
	codigo: string;
	status?: "preservado" | "pendente" | "atualizado";
	motivo?: string;
	precisao?: string;
	latitude?: number;
	longitude?: number;
}

interface ComponenteEndereco {
	types?: string[];
	shortText?: string;
	longText?: string;
}

interface ResultadoGoogle {
	partialMatch?: boolean;
	types?: string[];
	granularity?: string;
	location?: { latitude: number; longitude: number };
	addressComponents?: ComponenteEndereco[];
	postalAddress?: { locality?: string; regionCode?: string };
}

interface RespostaGoogle {
	results?: ResultadoGoogle[];
}

const normal = (v: unknown) =>
	String(v || "")
		.normalize("NFD")
		.replace(/[\u0300-\u036f]/g, "")
		.toLowerCase()
		.trim();
async function executar() {
	const destino = process.argv[2];
	if (!destino || !path.isAbsolute(destino))
		throw Error("Informe diretório absoluto para backup e relatório.");
	fs.mkdirSync(destino, { recursive: true });
	const backup = path.join(destino, "antes.json");
	if (fs.existsSync(backup)) throw Error("Backup existente; utilize outro diretório.");
	const chave = process.env.GOOGLE_GEOCODING_API_KEY;
	if (!chave) throw Error("Chave ausente.");
	const rows = (
		await pool.query<Imovel>(
			"SELECT id,codigo_referencia,logradouro,numero,bairro,cidade,estado,cep,latitude,longitude,atualizado_em FROM imoveis ORDER BY id",
		)
	).rows;
	fs.writeFileSync(backup, JSON.stringify(rows, null, 2));
	const relatorio: ItemRelatorio[] = [];
	const cache = new Map<string, RespostaGoogle>();
	let bloqueado = false;
	const salvar = () =>
		fs.writeFileSync(path.join(destino, "resultado.json"), JSON.stringify(relatorio, null, 2));
	for (const i of rows) {
		const item: ItemRelatorio = { id: i.id, codigo: i.codigo_referencia };
		relatorio.push(item);
		if (i.latitude != null || i.longitude != null) {
			item.status = "preservado";
			salvar();
			continue;
		}
		if (!i.logradouro || !i.cidade || !i.estado) {
			item.status = "pendente";
			item.motivo = "Endereço incompleto";
			salvar();
			continue;
		}
		if (bloqueado) {
			item.status = "pendente";
			item.motivo = "Consulta interrompida por cota ou configuração";
			salvar();
			continue;
		}
		const endereco = [i.logradouro, i.numero, i.bairro, i.cidade, i.estado, i.cep, "Brasil"]
			.filter(Boolean)
			.join(", ");
		try {
			let d = cache.get(endereco);
			if (!d) {
				const r = await fetch(
					`https://geocode.googleapis.com/v4/geocode/address/${encodeURIComponent(endereco)}?languageCode=pt-BR`,
					{ headers: { "X-Goog-Api-Key": chave }, signal: AbortSignal.timeout(12000) },
				);
				if (!r.ok) {
					if ([401, 403, 429].includes(r.status)) bloqueado = true;
					throw Error(`Google HTTP ${r.status}`);
				}
				d = (await r.json()) as RespostaGoogle;
				cache.set(endereco, d);
				await new Promise((r) => setTimeout(r, 250));
			}
			const r = d.results?.[0],
				p = r?.location;
			if (
				!r ||
				d.results?.length !== 1 ||
				r.partialMatch ||
				!r.types?.some((t) => ["street_address", "premise", "subpremise"].includes(t)) ||
				!["ROOFTOP", "RANGE_INTERPOLATED"].includes(r.granularity ?? "")
			) {
				item.status = "pendente";
				item.motivo = "Resultado genérico, ambíguo ou sem precisão de endereço";
				salvar();
				continue;
			}
			const estado = r.addressComponents?.find((c) =>
				c.types?.includes("administrative_area_level_1"),
			)?.shortText;
			const cidade =
				r.postalAddress?.locality ||
				r.addressComponents?.find((c) => c.types?.includes("administrative_area_level_2"))
					?.longText;
			if (
				normal(estado) !== normal(i.estado) ||
				normal(cidade) !== normal(i.cidade) ||
				r.postalAddress?.regionCode !== "BR"
			) {
				item.status = "pendente";
				item.motivo = "Município ou UF retornados diferem do cadastro";
				salvar();
				continue;
			}
			if (
				!p ||
				!Number.isFinite(p.latitude) ||
				!Number.isFinite(p?.longitude) ||
				Math.abs(p.latitude) > 90 ||
				Math.abs(p.longitude) > 180
			)
				throw Error("Coordenadas inválidas");
			const salvo = await pool.query(
				"UPDATE imoveis SET latitude=$1,longitude=$2,atualizado_em=clock_timestamp() WHERE id=$3 AND latitude IS NULL AND longitude IS NULL AND logradouro IS NOT DISTINCT FROM $4 AND numero IS NOT DISTINCT FROM $5 AND cidade IS NOT DISTINCT FROM $6 AND estado IS NOT DISTINCT FROM $7 AND bairro IS NOT DISTINCT FROM $8 AND cep IS NOT DISTINCT FROM $9 RETURNING id",
				[
					p.latitude,
					p.longitude,
					i.id,
					i.logradouro,
					i.numero,
					i.cidade,
					i.estado,
					i.bairro,
					i.cep,
				],
			);
			item.status = salvo.rowCount ? "atualizado" : "preservado";
			item.precisao = r.granularity;
			item.latitude = p.latitude;
			item.longitude = p.longitude;
		} catch (e) {
			const erro = e as Error;
			item.status = "pendente";
			item.motivo = erro.name === "TimeoutError" ? "Tempo de consulta excedido" : erro.message;
		}
		salvar();
	}
	const resumo = relatorio.reduce<Record<string, number>>((a, i) => {
		const chave = i.status ?? "";
		a[chave] = (a[chave] || 0) + 1;
		return a;
	}, {});
	console.log(
		JSON.stringify({
			total: rows.length,
			...resumo,
			relatorio: path.join(destino, "resultado.json"),
		}),
	);
}
executar()
	.catch((e: unknown) => {
		console.error(e instanceof Error ? e.message : e);
		process.exitCode = 1;
	})
	.finally(() => pool.end());
