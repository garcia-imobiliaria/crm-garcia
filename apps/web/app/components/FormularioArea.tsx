"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

import { equipeMapeamento, erroMapeamento, listaMapeamento } from "@/lib/mapeamento-client";

import SelecaoMultipla from "./SelecaoMultipla";
import VinculosArea from "./VinculosArea";

import type { FichaArea } from "@crm/shared";

interface Equipe {
	usuario: string;
	nome: string;
	padrao: string[];
	usuarios: { id: string; nome: string; perfil: string }[];
}
const CORES = [
	"#d32f2f",
	"#7b1fa2",
	"#3949ab",
	"#1976d2",
	"#00897b",
	"#388e3c",
	"#fbc02d",
	"#f57c00",
	"#ef5350",
	"#ba68c8",
	"#7986cb",
	"#42a5f5",
	"#26a69a",
	"#81c784",
	"#ffee58",
	"#ffb74d",
	"#ffffff",
	"#dddddd",
	"#bbbbbb",
	"#888888",
	"#444444",
	"#000000",
	"#795548",
	"#a1887f",
];

/** Area editor using the same cards and save bar as property creation. */
export default function FormularioArea({ id }: { id: string }) {
	const router = useRouter();
	const [area, editar] = useState<FichaArea | null>(null),
		[equipe, setEquipe] = useState<Equipe | null>(null),
		[erro, avisar] = useState(""),
		[salvando, ocupar] = useState(false);
	useEffect(() => {
		const abort = new AbortController();
		void (async () => {
			try {
				const [resposta, pessoas] = await Promise.all([
					fetch("/api/mapeamento", { signal: abort.signal }),
					fetch("/api/mapeamento/equipe", { signal: abort.signal }),
				]);
				if (!resposta.ok || !pessoas.ok) throw new Error("Não foi possível carregar a ficha.");
				const item = listaMapeamento
					.parse(await resposta.json())
					.dados.find((item) => item.id === id);
				if (!item?.editavel) throw new Error("Área indisponível para edição.");
				const acessos = equipeMapeamento.parse(await pessoas.json());
				setEquipe(acessos);
				const salvo = sessionStorage.getItem(`crm-area-rascunho-${id}`);
				let rascunho: FichaArea | undefined;
				if (salvo) {
					const validado = listaMapeamento.safeParse({ dados: [JSON.parse(salvo)] });
					if (validado.success && validado.data.dados[0]?.versao === item.versao)
						rascunho = validado.data.dados[0];
					sessionStorage.removeItem(`crm-area-rascunho-${id}`);
				}
				editar(
					rascunho ?? {
						...item,
						ficha: { ...item.ficha, acessos: item.ficha?.acessos ?? acessos.padrao },
					},
				);
			} catch (falha) {
				if (!abort.signal.aborted) avisar(String(falha));
			}
		})();
		return () => abort.abort();
	}, [id]);
	async function salvar(evento: React.SubmitEvent<HTMLFormElement>) {
		evento.preventDefault();
		if (!area || salvando) return;
		avisar("");
		ocupar(true);
		try {
			const resultado = await fetch("/api/mapeamento", {
				method: "POST",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify(area),
			});
			if (!resultado.ok)
				throw new Error(await erroMapeamento(resultado, "Não foi possível salvar."));
			sessionStorage.removeItem(`crm-area-rascunho-${id}`);
			router.push(`/mapeamento?area=${id}`);
		} catch (falha) {
			avisar(falha instanceof Error ? falha.message : "Erro ao salvar.");
		} finally {
			ocupar(false);
		}
	}
	if (!area)
		return (
			<div className="crm-sheet" role="status">
				{erro || "Carregando ficha…"}
			</div>
		);
	const definirCor = (cor: string) => editar({ ...area, cor });
	const fixos =
		equipe?.usuarios
			.filter((usuario) => usuario.perfil === "administrador" || usuario.id === area.criador_id)
			.map((usuario) => usuario.id) ?? [];
	return (
		<form className="crm-property-form crm-area-formulario" onSubmit={salvar}>
			{erro && (
				<p role="alert" className="crm-area-erro">
					{erro}
				</p>
			)}
			<section className="crm-form-card">
				<header>
					<span>01</span>
					<h2>Identificação e aparência</h2>
				</header>
				<label className="crm-field">
					Título
					<input
						required
						maxLength={200}
						value={area.nome}
						onChange={(evento) => editar({ ...area, nome: evento.target.value })}
					/>
				</label>
				<div className="crm-area-aparencia">
					{(["demarcacao", "borda"] as const).map((tipo) => {
						const corAtual = tipo === "demarcacao" ? area.cor : (area.ficha?.linha ?? area.cor);
						const mudar = (cor: string) =>
							tipo === "demarcacao" ?
								definirCor(cor)
							:	editar({ ...area, ficha: { ...area.ficha, linha: cor } });
						return (
							<details className="crm-cor-picker" key={tipo}>
								<summary>
									<span style={{ background: corAtual }} />
									{tipo === "demarcacao" ? "Cor da demarcação" : "Cor da borda"}
									<span aria-hidden="true">⌄</span>
								</summary>
								<div className="crm-paleta">
									{CORES.map((cor) => (
										<button
											type="button"
											key={cor}
											aria-label={`Cor ${cor}`}
											aria-pressed={corAtual === cor}
											style={{ background: cor }}
											onClick={() => mudar(cor)}
										>
											{corAtual === cor ? "✓" : ""}
										</button>
									))}
								</div>
								<label>
									Cor personalizada
									<input
										type="color"
										value={corAtual}
										onChange={(evento) => mudar(evento.target.value)}
									/>
								</label>
							</details>
						);
					})}
					<label className="crm-area-opacidade">
						Opacidade <output>{area.opacidade}%</output>
						<input
							aria-label="Opacidade"
							type="range"
							min={0}
							max={100}
							step={1}
							value={area.opacidade}
							onChange={(evento) => editar({ ...area, opacidade: Number(evento.target.value) })}
						/>
					</label>
				</div>
			</section>
			<section className="crm-form-card">
				<header>
					<span>02</span>
					<h2>Valor e descrição</h2>
				</header>
				<label className="crm-field crm-area-preco">
					Valor
					<span className="crm-money-field">
						<span aria-hidden="true">R$</span>
						<input
							aria-label="Valor"
							inputMode="numeric"
							value={
								area.ficha?.valor == null ?
									""
								:	area.ficha.valor.toLocaleString("pt-BR", {
										minimumFractionDigits: 2,
										maximumFractionDigits: 2,
									})
							}
							onChange={(evento) =>
								editar({
									...area,
									ficha: {
										...area.ficha,
										valor:
											evento.target.value ?
												Number(evento.target.value.replaceAll(/\D/g, "")) / 100
											:	undefined,
									},
								})
							}
						/>
					</span>
				</label>
				<label className="crm-field">
					Descrição
					<textarea
						rows={7}
						maxLength={30000}
						value={area.ficha?.descricao ?? ""}
						onChange={(evento) =>
							editar({ ...area, ficha: { ...area.ficha, descricao: evento.target.value } })
						}
					/>
				</label>
			</section>
			<section className="crm-form-card">
				<header>
					<span>03</span>
					<h2>Imóveis e responsáveis</h2>
				</header>
				<VinculosArea
					area={area}
					selecionar={(imoveis) => editar((atual) => (atual ? { ...atual, imoveis } : null))}
					rascunho={() => sessionStorage.setItem(`crm-area-rascunho-${id}`, JSON.stringify(area))}
					atualizar={(ficha) =>
						editar((atual) => (atual ? { ...atual, ficha: { ...atual.ficha, ...ficha } } : null))
					}
				/>
			</section>
			<section className="crm-form-card">
				<header>
					<span>04</span>
					<h2>Permissão de visualizar</h2>
				</header>
				<SelecaoMultipla
					titulo="Pessoas com acesso"
					itens={
						equipe?.usuarios.map((usuario) => ({
							id: usuario.id,
							nome: usuario.nome,
							detalhe: usuario.perfil,
							fixo: fixos.includes(usuario.id),
						})) ?? []
					}
					selecionados={[...new Set([...fixos, ...(area.ficha?.acessos ?? [])])]}
					alterar={(ids) =>
						editar({
							...area,
							ficha: {
								...area.ficha,
								acessos: ids.filter((usuario) => !fixos.includes(usuario)).sort(),
							},
						})
					}
				/>
			</section>
			<footer className="crm-form-save">
				<span>As alterações da ficha serão gravadas ao salvar.</span>
				<a href={`/mapeamento?area=${id}`}>Cancelar</a>
				<button type="submit" className="crm-primary" disabled={salvando}>
					{salvando ? "Salvando…" : "Salvar área"}
				</button>
			</footer>
		</form>
	);
}
