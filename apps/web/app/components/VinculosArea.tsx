"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useEffectEvent, useState } from "react";

import { propertyDetailResponse } from "@crm/shared";

import { imoveisMapeamento } from "@/lib/mapeamento-client";

import SelecaoMultipla from "./SelecaoMultipla";

import type { FichaArea, PropertyFile } from "@crm/shared";

interface Opcao {
	id: string;
	nome: string;
	vinculado: boolean;
	sugerido?: boolean;
	foto?: string | null;
}

/** Vínculos em rascunho; nenhuma seleção altera o cadastro antes de salvar a ficha. */
export default function VinculosArea({
	area,
	atualizar,
	selecionar,
	rascunho,
}: {
	area: FichaArea;
	atualizar: (ficha: NonNullable<FichaArea["ficha"]>) => void;
	selecionar: (ids: string[]) => void;
	rascunho: () => void;
}) {
	const [itens, listar] = useState<Opcao[]>([]),
		[ids, marcar] = useState<string[]>([]),
		[detalhes, mostrar] = useState<PropertyFile[]>([]),
		[aviso, avisar] = useState("");
	const receber = useEffectEvent((lista: Opcao[]) => {
		listar(lista);
		const novo = new URLSearchParams(location.search).get("imovel");
		const escolhidos =
			area.imoveis ?? lista.filter((item) => item.vinculado).map((item) => item.id);
		const selecionados = [
			...new Set([
				...escolhidos,
				...(novo && lista.some((item) => item.id === novo && item.sugerido) ? [novo] : []),
			]),
		];
		if (novo && !lista.some((item) => item.id === novo && item.sugerido))
			avisar(
				"Imóvel criado. Cadastre sua localização dentro da área ou a até 50 metros para vinculá-lo.",
			);
		marcar(selecionados);
		selecionar(selecionados);
	});
	useEffect(() => {
		const abort = new AbortController();
		async function carregar() {
			try {
				const resposta = await fetch(`/api/mapeamento/${area.id}/imoveis`, {
					signal: abort.signal,
				});
				if (!resposta.ok) throw new Error("Imóveis indisponíveis.");
				const lista = imoveisMapeamento.parse(await resposta.json()).dados;
				if (!abort.signal.aborted) receber(lista);
			} catch (erro) {
				if (!abort.signal.aborted) avisar(String(erro));
			}
		}
		void carregar();
		return () => abort.abort();
	}, [area.id]);
	const atualizarPartes = useEffectEvent((dados: PropertyFile[]) => {
		mostrar(dados);
		const donos = [
			...new Map(
				dados.flatMap((item) => item.proprietarios ?? []).map((pessoa) => [pessoa.id, pessoa]),
			).values(),
		];
		atualizar({
			proprietarios: donos.map((pessoa) => pessoa.id),
			proprietario: donos.map((pessoa) => pessoa.nome).join(", "),
			captador: [...new Set(dados.map((item) => item.responsaveis?.captador).filter(Boolean))].join(
				", ",
			),
		});
	});
	useEffect(() => {
		const abort = new AbortController();
		async function carregar() {
			try {
				const dados = await Promise.all(
					ids.map(async (id) => {
						const resposta = await fetch(`/api/imoveis/${id}`, { signal: abort.signal });
						if (!resposta.ok) throw new Error("Responsáveis indisponíveis.");
						return propertyDetailResponse.parse(await resposta.json()).dados;
					}),
				);
				if (!abort.signal.aborted) atualizarPartes(dados);
			} catch (erro) {
				if (!abort.signal.aborted) avisar(String(erro));
			}
		}
		void carregar();
		return () => abort.abort();
	}, [ids]);
	function mudar(novos: string[]) {
		marcar(novos);
		selecionar(novos);
	}
	return (
		<div className="crm-area-vinculos">
			<SelecaoMultipla
				titulo="Imóveis vinculados"
				itens={itens
					.filter((item) => item.sugerido || ids.includes(item.id))
					.map((item) => ({
						id: item.id,
						nome: item.nome,
						foto: item.foto,
						detalhe:
							item.sugerido ?
								"Dentro ou até 50 m da borda"
							:	"Revise a localização antes de salvar",
					}))}
				selecionados={ids}
				alterar={mudar}
				renderizar={(item, remover) => {
					const detalhe = detalhes.find((dado) => dado.id === item.id);
					return (
						<>
							{item.foto ?
								<Image unoptimized src={item.foto} alt="" width={96} height={72} />
							:	<span className="crm-selecao-avatar" aria-hidden="true">
									⌂
								</span>
							}
							<div>
								<small>Imóvel</small>
								<strong>{item.nome}</strong>
							</div>
							<div>
								<small>Proprietário</small>
								<span>
									{detalhe?.proprietarios?.map((dono) => dono.nome).join(", ") || "Não informado"}
								</span>
							</div>
							<div>
								<small>Captador</small>
								<span>{detalhe?.responsaveis?.captador || "Não informado"}</span>
							</div>
							<button type="button" aria-label={`Remover ${item.nome}`} onClick={remover}>
								×
							</button>
						</>
					);
				}}
			/>
			<p className="crm-muted">
				Somente imóveis dentro da área ou a até 50 metros da borda. Cadastre a localização do imóvel
				caso ele não apareça.
			</p>
			<Link
				className="crm-area-novo-imovel"
				href={`/imovel/novo?area=${area.id}`}
				onClick={rascunho}
			>
				＋ Cadastrar imóvel para esta área
			</Link>
			<p role="status">{aviso}</p>
		</div>
	);
}
