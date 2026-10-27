"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

import {
	ambientesDaVistoria,
	caracteristicaDaVistoria,
	distribuirMobilia,
	itemNoAmbiente,
	itensDaVistoria,
	marcaDeMobilia,
	mobiliadoNaVistoria,
	propertyWriteResponse,
} from "@crm/shared";

import { enviarApi } from "@/lib/api-client";

import type { SubmitEvent } from "react";

import type { CatalogoCaracteristicas, ImovelCompleto } from "./tipos";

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

/**
 * Inventory-only property editor, retaining the regular property permissions and approval flow.
 *
 * @param props - Component props.
 * @param props.imovel - Property being edited.
 * @param props.catalogo - Feature catalog.
 * @param props.retorno - Where to go after saving.
 *
 * @returns The rendered element.
 */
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
	const caracteristicasIniciais = catalogo.dados.filter((caracteristica) =>
		imovel.caracteristicas.includes(caracteristica.codigo),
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
					(key in imovel ?
						imovel[key as keyof ImovelCompleto]
					:	imovel.dados_complementares?.[key as keyof typeof imovel.dados_complementares]) ??
						(ambientesIniciais.filter((ambiente) => ambiente.id.startsWith(`${key}:`)).length ||
							""),
				),
			]),
		),
	);
	const [mobiliado, setMobiliado] = useState(
			mobiliadoNaVistoria({ ...imovel, caracteristicas: caracteristicasIniciais }),
		),
		[caracteristicas, setCaracteristicas] = useState(imovel.caracteristicas);
	const itens = catalogo.dados.filter(
		(item) =>
			caracteristicaDaVistoria(item) && (item.ativo || caracteristicas.includes(item.codigo)),
	);
	const moveis = itensDaVistoria(itens);
	const gerais = itens.filter(
		(item) =>
			!moveis.some((caracteristica) => caracteristica.codigo === item.codigo) &&
			!marcaDeMobilia(item) &&
			!/garagem|vaga|estacionamento/i.test(item.nome),
	);
	const grupos = [...new Set(gerais.map((item) => item.grupo || "Outras características"))];
	const [mobilia, setMobilia] = useState<Record<string, string[]>>(
		imovel.dados_complementares?.vistoria_mobilia ?? {},
	);
	const marcados = itens.filter((caracteristica) =>
		caracteristicas.includes(caracteristica.codigo),
	);
	const ambientes = ambientesDaVistoria({
		...imovel,
		quartos: Number(contagens.quartos) || 0,
		suites: Number(contagens.suites) || 0,
		banheiros: Number(contagens.banheiros) || 0,
		dados_complementares: {
			...imovel.dados_complementares,
			...Object.fromEntries(
				complementares.map(([campo]) => [
					campo,
					contagens[campo] === "" ? null : Number(contagens[campo]),
				]),
			),
		},
		caracteristicas: marcados,
	});
	const distribuicao = distribuirMobilia(ambientes, marcados, mobilia);
	const pendentes = itensDaVistoria(marcados).filter(
		(caracteristica) =>
			!Object.values(distribuicao).some((codes) => codes.includes(caracteristica.codigo)),
	);
	function alterarMobilia(ambiente: string, codigo: string, checked: boolean) {
		if (checked && !caracteristicas.includes(codigo))
			setCaracteristicas([...caracteristicas, codigo]);
		setMobilia({
			...mobilia,
			[ambiente]:
				checked ?
					[...(distribuicao[ambiente] ?? []), codigo]
				:	(distribuicao[ambiente] ?? []).filter((codigoMarcado) => codigoMarcado !== codigo),
		});
	}

	async function salvar(evento: SubmitEvent<HTMLFormElement>) {
		evento.preventDefault();
		setErro("");
		setSalvando(true);
		try {
			const contagem = (key: string) => (contagens[key] === "" ? null : Number(contagens[key]));
			if (
				Number(contagem("suites")) > Number(contagem("quartos")) ||
				Number(contagem("suites")) + Number(contagem("lavabos")) > Number(contagem("banheiros"))
			)
				throw new Error(
					"Revise os totais: quartos incluem suítes e banheiros incluem suítes e lavabos.",
				);
			const extras: Record<string, unknown> = Object.fromEntries(
				complementares
					.filter(([campo]) => contagem(campo) !== (imovel.dados_complementares?.[campo] ?? null))
					.map(([campo]) => [campo, contagem(campo)]),
			);
			if (mobiliado) extras.vistoria_mobilia = distribuicao;
			const body = {
				...Object.fromEntries(
					principais
						.filter(([campo]) => contagem(campo) !== imovel[campo])
						.map(([campo]) => [campo, contagem(campo)]),
				),
				...(Object.keys(extras).length ? { dados_complementares: extras } : {}),
				...(mobiliado !== imovel.mobiliado ? { mobiliado } : {}),
				...(JSON.stringify(caracteristicas) !== JSON.stringify(imovel.caracteristicas) ?
					{ caracteristicas }
				:	{}),
			};
			if (Object.keys(body).length) {
				const resposta = await enviarApi(`/imoveis/${imovel.id}`, propertyWriteResponse, {
					method: "PUT",
					body,
				});
				if (resposta && "pendente" in resposta) {
					router.push(`${retorno}${retorno.includes("?") ? "&" : "?"}vistoriaPendente=1`);
					return;
				}
			}
			router.push(retorno);
			router.refresh();
		} catch (falha) {
			setErro(falha instanceof Error ? falha.message : "Não foi possível salvar.");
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
								onChange={(evento) => setContagens({ ...contagens, [key]: evento.target.value })}
							/>
						</label>
					))}
				</div>
				<label className="crm-private-switch">
					<input
						type="checkbox"
						checked={mobiliado}
						onChange={(evento) => {
							setMobiliado(evento.target.checked);
							if (!evento.target.checked)
								setCaracteristicas(
									caracteristicas.filter(
										(code) =>
											!catalogo.dados.some(
												(caracteristica) =>
													caracteristica.codigo === code && marcaDeMobilia(caracteristica),
											),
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
								.filter((item) => (item.grupo || "Outras características") === grupo)
								.map((item) => (
									<label key={item.codigo}>
										<input
											type="checkbox"
											checked={caracteristicas.includes(item.codigo)}
											onChange={(evento) =>
												setCaracteristicas(
													evento.target.checked ?
														[...caracteristicas, item.codigo]
													:	caracteristicas.filter((codigoMarcado) => codigoMarcado !== item.codigo),
												)
											}
										/>
										{item.nome}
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
							Itens cadastrados sem ambiente:{" "}
							{pendentes.map((caracteristica) => caracteristica.nome).join(", ")}. Selecione onde
							estão para incluí-los na vistoria.
						</p>
					)}
					{ambientes.length === 0 && (
						<p>Informe acima a quantidade de ambientes para distribuir a mobília.</p>
					)}
					{ambientes.map((ambiente) => (
						<details key={ambiente.id} className="crm-inspection-room" open>
							<summary>{ambiente.nome}</summary>
							<fieldset className="crm-inspection-features">
								<legend className="sr-only">{ambiente.nome}</legend>
								<div>
									{moveis
										.filter((caracteristica) => itemNoAmbiente(caracteristica, ambiente))
										.map((caracteristica) => (
											<label key={caracteristica.codigo}>
												<input
													type="checkbox"
													checked={(distribuicao[ambiente.id] ?? []).includes(
														caracteristica.codigo,
													)}
													onChange={(evento) =>
														alterarMobilia(
															ambiente.id,
															caracteristica.codigo,
															evento.target.checked,
														)
													}
												/>
												{caracteristica.nome}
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
