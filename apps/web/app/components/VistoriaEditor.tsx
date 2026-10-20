"use client";
import { useState, type SubmitEvent } from "react";
import { useRouter } from "next/navigation";
import { propertyWriteResponse } from "@crm/shared";
import { enviarApi } from "@/lib/api-client";
import type { ImovelCompleto, CatalogoCaracteristicas } from "./tipos";
const principais = [
	["quartos", "Quartos (incluindo suítes)"],
	["suites", "Suítes"],
	["banheiros", "Banheiros (incluindo suítes e lavabos)"],
	["vagas_garagem", "Vagas de garagem"],
] as const;
const complementares = [
	["salas", "Salas"],
	["cozinhas", "Cozinhas"],
	["areas_servico", "Áreas de serviço"],
	["varandas", "Varandas / terraços"],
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
	const [contagens, setContagens] = useState<Record<string, string>>(() =>
		Object.fromEntries(
			[...principais, ...complementares].map(([key]) => [
				key,
				String(
					(key in imovel
						? imovel[key as keyof ImovelCompleto]
						: imovel.dados_complementares?.[key as keyof typeof imovel.dados_complementares]) ?? "",
				),
			]),
		),
	);
	const [mobiliado, setMobiliado] = useState(imovel.mobiliado ?? false),
		[caracteristicas, setCaracteristicas] = useState(imovel.caracteristicas);
	const itens = catalogo.dados.filter(
		(x) => x.categoria !== "condominio" && (x.ativo || caracteristicas.includes(x.codigo)),
	);
	const grupos = [...new Set(itens.map((x) => x.grupo || "Outras características"))];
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
			const extras = Object.fromEntries(
				complementares
					.filter(([k]) => n(k) !== (imovel.dados_complementares?.[k] ?? null))
					.map(([k]) => [k, n(k)]),
			);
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
					router.push("/solicitacoes-edicao?enviado=1");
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
						onChange={(e) => setMobiliado(e.target.checked)}
					/>
					<span>Mobiliado</span>
				</label>
			</section>
			<section className="crm-form-card">
				<header>
					<span>02</span>
					<h2>Itens para vistoria</h2>
				</header>
				{grupos.map((grupo) => (
					<fieldset key={grupo} className="crm-inspection-features">
						<legend>{grupo}</legend>
						<div>
							{itens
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
