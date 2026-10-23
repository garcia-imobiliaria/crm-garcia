"use client";
import { useState, type SubmitEvent } from "react";
import { useRouter } from "next/navigation";
import {
	ambientesDaVistoria,
	marcaDeMobilia,
	mobiliadoNaVistoria,
	caracteristicaDaVistoria,
	distribuirMobilia,
	itensDaVistoria,
	itemNoAmbiente,
	propertyWriteResponse,
} from "@crm/shared";
import { enviarApi } from "@/lib/api-client";
import type { ImovelCompleto, CatalogoCaracteristicas } from "./tipos";
const principais = [
	["quartos", "Quartos (incluindo suítes)"],
	["suites", "Suítes"],
	["banheiros", "Banheiros (incluindo suítes e lavabos)"],
] as const;
const complementares = [
	["salas", "Salas"],
	["cozinhas", "Cozinhas"],
	["areas_servico", "Áreas de serviço"],
	["varandas", "Varandas"],
	["terracos", "Terraços"],
	["dependencias", "Dependências"],
	["lavabos", "Lavabos"],
	["quintais", "Quintais"],
] as const;

/** Inventory-only property editor, retaining the regular property permissions and approval flow. */
export default function VistoriaEditor({
	imovel,
	catalogo,
	retorno,
}: {
	imovel: ImovelCompleto;
	catalogo: CatalogoCaracteristicas;
	retorno: string;
}) {
	const router = useRouter(),
		[erro, setErro] = useState(""),
		[salvando, setSalvando] = useState(false);
	const caracteristicasIniciais = catalogo.dados.filter((f) =>
		imovel.caracteristicas.includes(f.codigo),
	);
	const ambientesIniciais = ambientesDaVistoria({
		...imovel,
		caracteristicas: caracteristicasIniciais,
	});
	const [contagens, setContagens] = useState<Record<string, string>>(() =>
		Object.fromEntries(
			[...principais, ...complementares].map(([key]) => [
				key,
				String(
					(key in imovel
						? imovel[key as keyof ImovelCompleto]
						: imovel.dados_complementares?.[key as keyof typeof imovel.dados_complementares]) ??
						(ambientesIniciais.filter((a) => a.id.startsWith(`${key}:`)).length || ""),
				),
			]),
		),
	);
	const [mobiliado, setMobiliado] = useState(
			mobiliadoNaVistoria({ ...imovel, caracteristicas: caracteristicasIniciais }),
		),
		[caracteristicas, setCaracteristicas] = useState(imovel.caracteristicas);
	const itens = catalogo.dados.filter(
		(x) => caracteristicaDaVistoria(x) && (x.ativo || caracteristicas.includes(x.codigo)),
	);
	const moveis = itensDaVistoria(itens);
	const gerais = itens.filter(
		(x) =>
			!moveis.some((f) => f.codigo === x.codigo) &&
			!marcaDeMobilia(x) &&
			!/garagem|vaga|estacionamento/i.test(x.nome),
	);
	const grupos = [...new Set(gerais.map((x) => x.grupo || "Outras características"))];
	const [mobilia, setMobilia] = useState<Record<string, string[]>>(
		imovel.dados_complementares?.vistoria_mobilia ?? {},
	);
	const marcados = itens.filter((f) => caracteristicas.includes(f.codigo));
	const ambientes = ambientesDaVistoria({
		...imovel,
		quartos: Number(contagens.quartos) || 0,
		suites: Number(contagens.suites) || 0,
		banheiros: Number(contagens.banheiros) || 0,
		dados_complementares: {
			...imovel.dados_complementares,
			...Object.fromEntries(
				complementares.map(([k]) => [k, contagens[k] === "" ? null : Number(contagens[k])]),
			),
		},
		caracteristicas: marcados,
	});
	const distribuicao = distribuirMobilia(ambientes, marcados, mobilia);
	const pendentes = itensDaVistoria(marcados).filter(
		(f) => !Object.values(distribuicao).some((codes) => codes.includes(f.codigo)),
	);
	function alterarMobilia(ambiente: string, codigo: string, checked: boolean) {
		if (checked && !caracteristicas.includes(codigo))
			setCaracteristicas([...caracteristicas, codigo]);
		setMobilia({
			...mobilia,
			[ambiente]: checked
				? [...(distribuicao[ambiente] ?? []), codigo]
				: (distribuicao[ambiente] ?? []).filter((c) => c !== codigo),
		});
	}

	async function salvar(e: SubmitEvent<HTMLFormElement>) {
		e.preventDefault();
		setErro("");
		setSalvando(true);
		try {
			const n = (key: string) => (contagens[key] === "" ? null : Number(contagens[key]));
			if (
				Number(n("suites")) > Number(n("quartos")) ||
				Number(n("suites")) + Number(n("lavabos")) > Number(n("banheiros"))
			)
				throw new Error(
					"Revise os totais: quartos incluem suítes e banheiros incluem suítes e lavabos.",
				);
			const extras: Record<string, unknown> = Object.fromEntries(
				complementares
					.filter(([k]) => n(k) !== (imovel.dados_complementares?.[k] ?? null))
					.map(([k]) => [k, n(k)]),
			);
			if (mobiliado) extras.vistoria_mobilia = distribuicao;
			const body = {
				...Object.fromEntries(
					principais.filter(([k]) => n(k) !== imovel[k]).map(([k]) => [k, n(k)]),
				),
				...(Object.keys(extras).length ? { dados_complementares: extras } : {}),
				...(mobiliado !== imovel.mobiliado ? { mobiliado } : {}),
				...(JSON.stringify(caracteristicas) !== JSON.stringify(imovel.caracteristicas)
					? { caracteristicas }
					: {}),
			};
			if (Object.keys(body).length) {
				const r = await enviarApi(`/imoveis/${imovel.id}`, propertyWriteResponse, {
					method: "PUT",
					body,
				});
				if (r && "pendente" in r) {
					router.push(`${retorno}${retorno.includes("?") ? "&" : "?"}vistoriaPendente=1`);
					return;
				}
			}
			router.push(retorno);
			router.refresh();
		} catch (e) {
			setErro(e instanceof Error ? e.message : "Não foi possível salvar.");
		} finally {
			setSalvando(false);
		}
	}
	return (
		<form className="crm-inspection-editor" onSubmit={salvar}>
			{erro && (
				<div className="crm-inspection-error" role="alert">
					{erro}
				</div>
			)}
			<section className="crm-form-card">
				<header>
					<span>01</span>
					<h2>Ambientes do imóvel</h2>
				</header>
				<p>{imovel.titulo || [imovel.logradouro, imovel.numero].filter(Boolean).join(", ")}</p>
				<div className="crm-form-grid crm-numeric-grid">
					{[...principais, ...complementares].map(([key, label]) => (
						<label key={key}>
							{label}
							<input
								type="number"
								min="0"
								max="50"
								step="1"
								value={contagens[key] ?? ""}
								onChange={(e) => setContagens({ ...contagens, [key]: e.target.value })}
							/>
						</label>
					))}
				</div>
				<label className="crm-private-switch">
					<input
						type="checkbox"
						checked={mobiliado}
						onChange={(e) => {
							setMobiliado(e.target.checked);
							if (!e.target.checked)
								setCaracteristicas(
									caracteristicas.filter(
										(code) => !catalogo.dados.some((f) => f.codigo === code && marcaDeMobilia(f)),
									),
								);
						}}
					/>
					<span>Mobiliado</span>
				</label>
			</section>
			<section className="crm-form-card">
				<header>
					<span>02</span>
					<h2>Características dos ambientes</h2>
				</header>
				{grupos.map((grupo) => (
					<fieldset key={grupo} className="crm-inspection-features">
						<legend>{grupo}</legend>
						<div>
							{gerais
								.filter((x) => (x.grupo || "Outras características") === grupo)
								.map((x) => (
									<label key={x.codigo}>
										<input
											type="checkbox"
											checked={caracteristicas.includes(x.codigo)}
											onChange={(e) =>
												setCaracteristicas(
													e.target.checked
														? [...caracteristicas, x.codigo]
														: caracteristicas.filter((c) => c !== x.codigo),
												)
											}
										/>
										{x.nome}
									</label>
								))}
						</div>
					</fieldset>
				))}
			</section>
			{mobiliado && (
				<section className="crm-form-card">
					<header>
						<span>03</span>
						<h2>Mobília por ambiente</h2>
					</header>
					{pendentes.length > 0 && (
						<p role="status">
							Itens cadastrados sem ambiente: {pendentes.map((f) => f.nome).join(", ")}. Selecione
							onde estão para incluí-los na vistoria.
						</p>
					)}
					{ambientes.length === 0 && (
						<p>Informe acima a quantidade de ambientes para distribuir a mobília.</p>
					)}
					{ambientes.map((a) => (
						<details key={a.id} className="crm-inspection-room" open>
							<summary>{a.nome}</summary>
							<fieldset className="crm-inspection-features">
								<legend className="sr-only">{a.nome}</legend>
								<div>
									{moveis
										.filter((f) => itemNoAmbiente(f, a))
										.map((f) => (
											<label key={f.codigo}>
												<input
													type="checkbox"
													checked={(distribuicao[a.id] ?? []).includes(f.codigo)}
													onChange={(e) => alterarMobilia(a.id, f.codigo, e.target.checked)}
												/>
												{f.nome}
											</label>
										))}
								</div>
							</fieldset>
						</details>
					))}
				</section>
			)}
			<div className="crm-inspection-save">
				<button type="button" className="crm-secondary" onClick={() => router.push(retorno)}>
					Cancelar
				</button>
				<button className="crm-primary" type="submit" disabled={salvando}>
					{salvando ? "Salvando…" : "Salvar características"}
				</button>
			</div>
		</form>
	);
}
