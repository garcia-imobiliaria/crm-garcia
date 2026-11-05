"use client";

import { useEffect, useEffectEvent, useState } from "react";

import { formOptions, propertyDetailResponse } from "@crm/shared";

import { equipeMapeamento, imoveisMapeamento } from "@/lib/mapeamento-client";

import SelecaoMultipla from "./SelecaoMultipla";
import SeletorBusca from "./SeletorBusca";

import type { FichaArea } from "@crm/shared";

interface Pessoa {
	id: string;
	nome: string;
}
interface Opcao {
	id: string;
	nome: string;
	vinculado: boolean;
	sugerido?: boolean;
	foto?: string | null;
}

async function consultar(url: string, signal?: AbortSignal) {
	const resposta = await fetch(url, { signal });
	if (!resposta.ok) throw new Error("Falha ao consultar imóveis.");
	const lista = imoveisMapeamento.parse(await resposta.json()).dados;
	const dados = await Promise.all(
		lista
			.filter((item) => item.vinculado)
			.map(async (item) => {
				const detalhe = await fetch(`/api/imoveis/${item.id}`, { signal });
				if (!detalhe.ok) throw new Error("Não foi possível consultar os responsáveis do imóvel.");
				return propertyDetailResponse.parse(await detalhe.json()).dados;
			}),
	);
	const pessoas = dados.flatMap((item) => item.proprietarios ?? []);
	const [acessos, formulario] = await Promise.all([
		fetch("/api/mapeamento/equipe", { signal }),
		fetch("/api/opcoes-cadastro", { signal }),
	]);
	if (!acessos.ok || !formulario.ok) throw new Error("Não foi possível consultar os contatos.");
	const equipe = equipeMapeamento.parse(await acessos.json()),
		contatos = formOptions.parse(await formulario.json()).contatos;
	return {
		lista,
		pessoas: [...new Map(pessoas.map((pessoa) => [pessoa.id, pessoa])).values()],
		contatos,
		nomes: dados
			.map((item) => item.responsaveis?.captador)
			.filter((nome): nome is string => Boolean(nome)),
		nome: equipe.nome,
	};
}

/** Property links with read-only owners and the usual contact picker for capturers. */
export default function VinculosArea({
	area,
	atualizar,
}: {
	area: FichaArea;
	atualizar: (ficha: NonNullable<FichaArea["ficha"]>) => void;
}) {
	const [itens, listar] = useState<Opcao[]>([]),
		[donos, opcoes] = useState<Pessoa[]>([]),
		[captadores, definir] = useState<Pessoa[]>([]),
		[aviso, avisar] = useState(""),
		[ocupado, ocupar] = useState(false);
	const url = `/api/mapeamento/${area.id}/imoveis`;
	function receber(dados: Awaited<ReturnType<typeof consultar>>) {
		listar(dados.lista);
		opcoes(dados.pessoas);
		definir(dados.contatos);
		const captador = area.ficha?.captador || dados.nomes[0] || dados.nome;
		atualizar({
			proprietarios: dados.pessoas.map((pessoa) => pessoa.id),
			proprietario: dados.pessoas.map((pessoa) => pessoa.nome).join(", "),
			captador,
			captador_id:
				area.ficha?.captador_id ?? dados.contatos.find((contato) => contato.nome === captador)?.id,
		});
	}
	const receberInicial = useEffectEvent(receber);
	useEffect(() => {
		const abort = new AbortController();
		async function carregar() {
			try {
				const dados = await consultar(url, abort.signal);
				if (!abort.signal.aborted) receberInicial(dados);
			} catch (erro) {
				if (!abort.signal.aborted) avisar(String(erro));
			}
		}
		void carregar();
		return () => abort.abort();
	}, [url]);
	async function mudar(ids: string[]) {
		if (ocupado) return;
		ocupar(true);
		avisar("");
		try {
			for (const item of itens) {
				const incluir = ids.includes(item.id);
				if (incluir === item.vinculado) continue;
				const resposta = await fetch(url, {
					method: "PUT",
					headers: { "Content-Type": "application/json" },
					body: JSON.stringify({ imovel: item.id, incluir }),
				});
				if (!resposta.ok) throw new Error("Não foi possível alterar o vínculo.");
			}
			receber(await consultar(url));
		} catch (erro) {
			avisar(String(erro));
		} finally {
			ocupar(false);
		}
	}
	return (
		<div className="crm-area-vinculos">
			<SelecaoMultipla
				titulo="Imóveis vinculados"
				itens={itens.map((item) => ({
					id: item.id,
					nome: item.nome,
					foto: item.foto,
					detalhe: item.sugerido ? "Dentro do contorno" : undefined,
				}))}
				selecionados={itens.filter((item) => item.vinculado).map((item) => item.id)}
				alterar={(ids) => void mudar(ids)}
				ocupado={ocupado}
			/>
			<a className="crm-area-novo-imovel" href={`/imovel/novo?area=${area.id}`}>
				＋ Cadastrar imóvel para esta área
			</a>
			<div className="crm-area-partes">
				<section>
					<h3>Proprietários</h3>
					{donos.length ?
						<div className="crm-area-pessoas">
							{donos.map((pessoa) => (
								<a className="crm-contact-item" href={`/contatos/${pessoa.id}`} key={pessoa.id}>
									<span className="crm-selecao-avatar">{pessoa.nome.slice(0, 1)}</span>
									<strong>{pessoa.nome}</strong>
								</a>
							))}
						</div>
					:	<p className="crm-muted">Os proprietários aparecerão após vincular um imóvel.</p>}
				</section>
				<section>
					<SeletorBusca
						label="Captador"
						valor={area.ficha?.captador_id ?? ""}
						opcoes={captadores.map((contato) => ({ value: contato.id, label: contato.nome }))}
						onChange={(id) =>
							atualizar({
								captador_id: id,
								captador: captadores.find((contato) => contato.id === id)?.nome,
							})
						}
						placeholder="Pesquisar contato pelo nome"
					/>
					{area.ficha?.captador && (
						<div className="crm-contact-item">
							<span className="crm-selecao-avatar">{area.ficha.captador.slice(0, 1)}</span>
							<strong>{area.ficha.captador}</strong>
						</div>
					)}
				</section>
			</div>
			<p role="status">{aviso}</p>
		</div>
	);
}
