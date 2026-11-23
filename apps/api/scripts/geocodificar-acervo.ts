import fs from "node:fs";
import path from "node:path";

import pool from "@crm/domain/src/comum/pool";

import { executarScript } from "./executar";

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

const normal = (valor: unknown) =>
	String(valor || "")
		.normalize("NFD")
		.replaceAll(/[\u0300-\u036f]/g, "")
		.toLowerCase()
		.trim();
async function executar() {
	const destino = process.argv[2];
	if (!destino || !path.isAbsolute(destino))
		throw new Error("Informe diretório absoluto para backup e relatório.");
	fs.mkdirSync(destino, { recursive: true });
	const backup = path.join(destino, "antes.json");
	if (fs.existsSync(backup)) throw new Error("Backup existente; utilize outro diretório.");
	const chave = process.env.GOOGLE_GEOCODING_API_KEY;
	if (!chave) throw new Error("Chave ausente.");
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
	for (const imovel of rows) {
		const item: ItemRelatorio = { id: imovel.id, codigo: imovel.codigo_referencia };
		relatorio.push(item);
		if (imovel.latitude != null || imovel.longitude != null) {
			item.status = "preservado";
			salvar();
			continue;
		}
		if (!imovel.logradouro || !imovel.cidade || !imovel.estado) {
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
		const endereco = [
			imovel.logradouro,
			imovel.numero,
			imovel.bairro,
			imovel.cidade,
			imovel.estado,
			imovel.cep,
			"Brasil",
		]
			.filter(Boolean)
			.join(", ");
		try {
			let geocodificacao = cache.get(endereco);
			if (!geocodificacao) {
				const resposta = await fetch(
					`https://geocode.googleapis.com/v4/geocode/address/${encodeURIComponent(endereco)}?languageCode=pt-BR`,
					{ headers: { "X-Goog-Api-Key": chave }, signal: AbortSignal.timeout(12000) },
				);
				if (!resposta.ok) {
					if ([401, 403, 429].includes(resposta.status)) bloqueado = true;
					throw new Error(`Google HTTP ${resposta.status}`);
				}
				geocodificacao = (await resposta.json()) as RespostaGoogle;
				cache.set(endereco, geocodificacao);
				await new Promise((resolver) => setTimeout(resolver, 250));
			}
			const resultado = geocodificacao.results?.[0],
				ponto = resultado?.location;
			if (
				!resultado ||
				geocodificacao.results?.length !== 1 ||
				resultado.partialMatch ||
				!resultado.types?.some((tipo) =>
					["street_address", "premise", "subpremise"].includes(tipo),
				) ||
				!["ROOFTOP", "RANGE_INTERPOLATED"].includes(resultado.granularity ?? "")
			) {
				item.status = "pendente";
				item.motivo = "Resultado genérico, ambíguo ou sem precisão de endereço";
				salvar();
				continue;
			}
			const estado = resultado.addressComponents?.find((componente) =>
				componente.types?.includes("administrative_area_level_1"),
			)?.shortText;
			const cidade =
				resultado.postalAddress?.locality ||
				resultado.addressComponents?.find((componente) =>
					componente.types?.includes("administrative_area_level_2"),
				)?.longText;
			if (
				normal(estado) !== normal(imovel.estado) ||
				normal(cidade) !== normal(imovel.cidade) ||
				resultado.postalAddress?.regionCode !== "BR"
			) {
				item.status = "pendente";
				item.motivo = "Município ou UF retornados diferem do cadastro";
				salvar();
				continue;
			}
			if (
				!ponto ||
				!Number.isFinite(ponto.latitude) ||
				!Number.isFinite(ponto?.longitude) ||
				Math.abs(ponto.latitude) > 90 ||
				Math.abs(ponto.longitude) > 180
			)
				throw new Error("Coordenadas inválidas");
			const salvo = await pool.query(
				"UPDATE imoveis SET latitude=$1,longitude=$2,atualizado_em=clock_timestamp() WHERE id=$3 AND latitude IS NULL AND longitude IS NULL AND logradouro IS NOT DISTINCT FROM $4 AND numero IS NOT DISTINCT FROM $5 AND cidade IS NOT DISTINCT FROM $6 AND estado IS NOT DISTINCT FROM $7 AND bairro IS NOT DISTINCT FROM $8 AND cep IS NOT DISTINCT FROM $9 RETURNING id",
				[
					ponto.latitude,
					ponto.longitude,
					imovel.id,
					imovel.logradouro,
					imovel.numero,
					imovel.cidade,
					imovel.estado,
					imovel.bairro,
					imovel.cep,
				],
			);
			item.status = salvo.rowCount ? "atualizado" : "preservado";
			item.precisao = resultado.granularity;
			item.latitude = ponto.latitude;
			item.longitude = ponto.longitude;
		} catch (erro) {
			item.status = "pendente";
			item.motivo =
				!(erro instanceof Error) ? String(erro)
				: erro.name === "TimeoutError" ? "Tempo de consulta excedido"
				: erro.message;
		}
		salvar();
	}
	const resumo = relatorio.reduce<Record<string, number>>((contagem, item) => {
		const chave = item.status ?? "";
		contagem[chave] = (contagem[chave] || 0) + 1;
		return contagem;
	}, {});
	console.log(
		JSON.stringify({
			total: rows.length,
			...resumo,
			relatorio: path.join(destino, "resultado.json"),
		}),
	);
}
await executarScript(executar);
