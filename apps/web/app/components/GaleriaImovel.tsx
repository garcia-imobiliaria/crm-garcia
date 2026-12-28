"use client";

import Image from "next/image";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";

import { galleryAnswer } from "@crm/shared";

import { LIMITE_FOTOS, motivoSemResposta, separarFotos } from "@/lib/envio-de-fotos";

import AvisoGaleria from "./AvisoGaleria";
import ConfirmarExclusaoFotos from "./ConfirmarExclusaoFotos";

import type { ChangeEvent } from "react";

import type { Foto } from "@/lib/tipos";

import type { FalhaGaleria } from "./AvisoGaleria";

/** The server answered and did not do what was asked; the message says why. */
class RecusaDoServidor extends Error {}

/**
 * Why a gallery request failed: what the server said, or that it never answered.
 *
 * @param falha - What was thrown.
 *
 * @returns The sentence shown to the person.
 */
function motivoDaFalha(falha: unknown): string {
	return falha instanceof RecusaDoServidor ? falha.message : motivoSemResposta(falha);
}

/** A removal waiting for confirmation, and where the focus goes afterwards. */
interface Exclusao {
	ids: string[];

	/** Button that asked; it gets the focus back while its photos still exist. */
	origem: HTMLElement;

	/** Position of the first photo to remove: whatever takes its place gets the focus. */
	indice: number;
}

/**
 * Photo manager of a property: upload, order, cover, titles and deletion.
 *
 * @param props - Component props.
 * @param props.id - Property ID.
 * @param props.fotos - Current photos.
 * @param props.titulo - Property title, for alternative texts.
 * @param props.podeEditar - Whether the user may change the photos.
 *
 * @returns The rendered element.
 */
export default function GaleriaImovel({
	id,
	fotos,
	titulo,
	podeEditar,
}: {
	id: string;
	fotos: Foto[];
	titulo: string;
	podeEditar: boolean;
}) {
	const router = useRouter();
	const seletorFotos = useRef<HTMLInputElement>(null);
	const botaoAdicionar = useRef<HTMLButtonElement>(null);
	const grade = useRef<HTMLDivElement>(null);

	/** Last request made: each new one waits for it, so none is lost or overtakes another. */
	const fila = useRef<Promise<void>>(Promise.resolve());
	const retornoDoFoco = useRef<Exclusao | null>(null);

	/** Order the server has: each move applies to it, not to what was on screen when asked. */
	const ordem = useRef<string[]>([]);
	const [enviando, setOcupado] = useState(false);
	const [atualizando, iniciarAtualizacao] = useTransition();
	const ocupado = enviando || atualizando;
	const [mensagem, setMensagem] = useState("");
	const [falha, setFalha] = useState<FalhaGaleria | null>(null);
	const [excluir, setExcluir] = useState<Exclusao | null>(null);
	const [selecao, setSelecao] = useState<string[]>([]),
		[arrastada, setArrastada] = useState<string | null>(null);
	const selecionadas = selecao.filter((id) => fotos.some((foto) => foto.id === id));
	const botao =
		"rounded border border-(--borda-d1d5dc) bg-(--fundo-ffffff) px-2 py-1 text-sm disabled:opacity-40";

	useEffect(() => {
		ordem.current = fotos.map((foto) => foto.id);
	}, [fotos]);

	// After the dialog closes and the gallery is up to date, put the focus back.
	useEffect(() => {
		const retorno = retornoDoFoco.current;
		if (!retorno || excluir || ocupado) return;
		retornoDoFoco.current = null;
		if (retorno.ids.every((pedida) => fotos.some((foto) => foto.id === pedida))) {
			retorno.origem.focus();
			return;
		}
		const cartoes = grade.current?.querySelectorAll("article");
		(cartoes?.[Math.min(retorno.indice, cartoes.length - 1)] ?? botaoAdicionar.current)?.focus();
	}, [excluir, fotos, ocupado]);

	function naFila(tarefa: () => Promise<void>) {
		const anterior = fila.current;
		fila.current = (async () => {
			await anterior;
			await tarefa();
		})();
		return fila.current;
	}

	/**
	 * Runs one action that locks the gallery.
	 *
	 * @param acao - The request; it answers with the success text or with what failed.
	 */
	async function executar(acao: () => Promise<string | FalhaGaleria>) {
		if (ocupado) return;
		setOcupado(true);
		setMensagem("");
		setFalha(null);
		await naFila(async () => {
			try {
				const resultado = await acao();
				if (typeof resultado === "string") {
					setMensagem(resultado);
					setSelecao([]);
				} else {
					setMensagem("");
					setFalha(resultado);
				}
			} catch (erro) {
				setMensagem("");
				const motivo = motivoDaFalha(erro);
				setFalha({ texto: motivo.charAt(0).toUpperCase() + motivo.slice(1) });
			} finally {
				iniciarAtualizacao(() => router.refresh());
				setOcupado(false);
			}
		});
	}

	/**
	 * Saves a title without locking the gallery: leaving the field is often a tap on another
	 * button, which a disabled button would swallow.
	 *
	 * @param fotoId - Photo being renamed.
	 * @param texto - New title.
	 */
	function salvarTitulo(fotoId: string, texto: string) {
		void naFila(async () => {
			try {
				await chamar(`/api/imoveis/${id}/fotos/${fotoId}`, {
					method: "PUT",
					headers: { "Content-Type": "application/json" },
					body: JSON.stringify({ titulo: texto }),
				});
				setMensagem("Título salvo.");
				setFalha((atual) => (atual?.tituloDe === fotoId ? null : atual));
			} catch (erro) {
				setFalha({
					texto: `O título não foi salvo: ${motivoDaFalha(erro)}`,
					tituloDe: fotoId,
				});
			} finally {
				router.refresh();
			}
		});
	}

	/**
	 * Sends a photo to another position, on top of the order the server has by then.
	 *
	 * @param fotoId - Photo being moved.
	 * @param destino - Index it goes to.
	 */
	async function gravarPosicao(fotoId: string, destino: number) {
		const ids = ordem.current.filter((outra) => outra !== fotoId);
		ids.splice(destino, 0, fotoId);
		await chamar(`/api/imoveis/${id}/fotos/ordem`, {
			method: "PUT",
			headers: { "Content-Type": "application/json" },
			body: JSON.stringify({ ids }),
		});
		ordem.current = ids;
	}

	/**
	 * Saves a typed position without locking the gallery, for the same reason as `salvarTitulo`.
	 *
	 * @param fotoId - Photo being moved.
	 * @param destino - Index it goes to.
	 */
	function salvarPosicao(fotoId: string, destino: number) {
		void naFila(async () => {
			try {
				await gravarPosicao(fotoId, destino);
				setMensagem("Ordem e capa atualizadas.");
				setFalha((atual) => (atual?.daPosicao ? null : atual));
			} catch (erro) {
				setFalha({ texto: `A ordem não foi salva: ${motivoDaFalha(erro)}`, daPosicao: true });
			} finally {
				router.refresh();
			}
		});
	}

	async function chamar(url: string, opcoes: RequestInit) {
		const resposta = await fetch(url, { ...opcoes, signal: AbortSignal.timeout(60000) });
		// A proxy in front of the CRM may answer with a page instead of JSON: keep its status.
		const texto = await resposta.text();
		let valor: unknown = null;
		try {
			valor = JSON.parse(texto);
		} catch {
			// Not JSON: the status below says what happened.
		}
		const corpo = galleryAnswer.safeParse(valor);
		const codigo = `o servidor respondeu ${String(resposta.status)}.`;
		if (!corpo.success)
			throw new RecusaDoServidor(resposta.ok ? "o servidor deu uma resposta inesperada." : codigo);
		if (!resposta.ok || !corpo.data.sucesso)
			throw new RecusaDoServidor(("mensagem" in corpo.data && corpo.data.mensagem) || codigo);
		return corpo.data;
	}
	async function enviar(evento: ChangeEvent<HTMLInputElement>) {
		const arquivos = Array.from(evento.target.files ?? []);
		evento.target.value = "";
		if (!arquivos.length) return;
		const { aceitas, recusadas } = separarFotos(arquivos, fotos.length);
		const total = String(arquivos.length);
		await executar(async () => {
			let enviadas = 0;
			for (const [posicao, foto] of aceitas.entries()) {
				setMensagem(`Enviando ${String(posicao + 1)} de ${String(aceitas.length)}…`);
				try {
					await chamar(`/api/imoveis/${id}/fotos`, {
						method: "POST",
						headers: { "Content-Type": foto.type },
						body: foto,
					});
					enviadas++;
				} catch (erro) {
					// A refusal is about this file; with no answer at all, the next ones would fail too.
					if (erro instanceof RecusaDoServidor)
						recusadas.push({ nome: foto.name, motivo: erro.message });
					else
						return {
							texto: `Envio interrompido: ${String(enviadas)} de ${total} fotos confirmadas. Motivo: ${motivoSemResposta(erro)} Confira a galeria antes de tentar novamente.`,
							faltam: aceitas.slice(posicao).map((pendente) => pendente.name),
							recusadas,
						};
				}
			}
			if (recusadas.length)
				return { texto: `${String(enviadas)} de ${total} fotos confirmadas.`, recusadas };
			return `${String(enviadas)} foto(s) adicionada(s).`;
		});
	}

	/**
	 * Whether the typed position exists; says so when it does not.
	 *
	 * @param destino - Index asked for.
	 *
	 * @returns True when there is such a position.
	 */
	function posicaoValida(destino: number) {
		if (Number.isInteger(destino) && destino >= 0 && destino < fotos.length) return true;
		setFalha({ texto: `Informe uma posição entre 1 e ${fotos.length}.` });
		return false;
	}

	/**
	 * Moves a photo from a button or a drag, locking the gallery meanwhile.
	 *
	 * @param fotoId - Photo being moved.
	 * @param destino - Index it goes to.
	 */
	function mover(fotoId: string, destino: number) {
		void executar(async () => {
			await gravarPosicao(fotoId, destino);
			return "Ordem e capa atualizadas.";
		});
	}
	function remover(ids: string[]) {
		void executar(async () => {
			await chamar(`/api/imoveis/${id}/fotos/remover`, {
				method: "POST",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify({ ids }),
			});
			return "Fotos removidas.";
		});
	}
	function fecharConfirmacao() {
		retornoDoFoco.current = excluir;
		setExcluir(null);
	}

	return (
		<section
			className="mb-8 rounded-lg bg-(--fundo-ffffff) p-4 shadow-sm"
			aria-labelledby="titulo-fotos"
			aria-busy={ocupado}
		>
			<div className="mb-4 flex flex-wrap items-center justify-between gap-3">
				<h2 id="titulo-fotos" className="font-semibold">
					Fotos do imóvel ({fotos.length})
				</h2>
				{podeEditar && (
					<>
						<button
							ref={botaoAdicionar}
							type="button"
							className="crm-primary"
							disabled={ocupado || fotos.length >= LIMITE_FOTOS}
							onClick={() => seletorFotos.current?.click()}
						>
							Adicionar fotos
						</button>
						<input
							ref={seletorFotos}
							hidden
							aria-label="Selecionar fotos"
							type="file"
							multiple
							accept="image/jpeg,image/png,image/webp"
							disabled={ocupado || fotos.length >= LIMITE_FOTOS}
							onChange={enviar}
						/>
					</>
				)}
			</div>
			{podeEditar && (
				<p className="mb-4 text-sm text-(--texto-6a7282)">
					Até {LIMITE_FOTOS} fotos, com 10 MB cada. A primeira foto é a capa. Salve o cadastro antes
					de adicionar fotos a um novo imóvel.
				</p>
			)}
			{!fotos.length && <p className="text-(--texto-6a7282)">Sem fotos cadastradas.</p>}
			{podeEditar && !!fotos.length && (
				<div className="crm-media-toolbar">
					<label>
						<input
							type="checkbox"
							checked={selecionadas.length === fotos.length}
							disabled={ocupado}
							onChange={(evento) =>
								setSelecao(evento.target.checked ? fotos.map((foto) => foto.id) : [])
							}
						/>{" "}
						Selecionar todas
					</label>
					<span>{selecionadas.length} selecionadas</span>
					<button
						className="crm-danger-button"
						disabled={ocupado || !selecionadas.length}
						onClick={(evento) =>
							setExcluir({
								ids: selecionadas,
								origem: evento.currentTarget,
								indice: fotos.findIndex((foto) => selecionadas.includes(foto.id)),
							})
						}
					>
						Excluir selecionadas
					</button>
				</div>
			)}
			{excluir && (
				<ConfirmarExclusaoFotos
					quantidade={excluir.ids.length}
					onCancelar={fecharConfirmacao}
					onConfirmar={() => {
						fecharConfirmacao();
						remover(excluir.ids);
					}}
				/>
			)}
			<div ref={grade} className="crm-media-grid">
				{fotos.map((foto, indice) => (
					<article
						key={foto.id}
						tabIndex={-1}
						aria-label={`Foto ${indice + 1}`}
						className={`crm-media-card ${selecionadas.includes(foto.id) ? "is-selected" : ""}`}
						onDragOver={(evento) => {
							if (podeEditar && !ocupado) evento.preventDefault();
						}}
						onDrop={(evento) => {
							evento.preventDefault();
							if (arrastada !== null && arrastada !== foto.id && podeEditar && !ocupado)
								mover(arrastada, indice);
							setArrastada(null);
						}}
					>
						<div className="crm-media-image">
							<Image
								src={foto.url}
								alt={foto.titulo || `${titulo} — foto ${indice + 1}`}
								width={480}
								height={280}
								unoptimized
								draggable={false}
								className="h-40 w-full rounded object-cover"
							/>
							{podeEditar && (
								<input
									aria-label={`Selecionar foto ${indice + 1}`}
									type="checkbox"
									disabled={ocupado}
									checked={selecionadas.includes(foto.id)}
									onChange={(evento) =>
										setSelecao((atual) =>
											evento.target.checked ?
												[...atual, foto.id]
											:	atual.filter((id) => id !== foto.id),
										)
									}
								/>
							)}
							<span>{indice === 0 ? "Capa" : `Foto ${indice + 1}`}</span>
						</div>
						{podeEditar && (
							<div className="crm-media-controls">
								<label className="crm-field">
									Título da foto
									<input
										key={foto.titulo || ""}
										defaultValue={foto.titulo || ""}
										maxLength={160}
										placeholder="Ex.: Sala de estar"
										disabled={ocupado}
										onBlur={(evento) => {
											const texto = evento.target.value.trim();
											if (texto !== (foto.titulo || "")) salvarTitulo(foto.id, texto);
										}}
									/>
								</label>
								<div className="crm-media-position">
									<label>
										Posição
										<input
											key={indice}
											aria-label={`Posição da foto ${indice + 1}`}
											type="number"
											min="1"
											max={fotos.length}
											defaultValue={indice + 1}
											disabled={ocupado}
											onBlur={(evento) => {
												if (evento.target.value !== String(indice + 1)) {
													const destino = Number(evento.target.value) - 1;
													if (posicaoValida(destino) && destino !== indice)
														salvarPosicao(foto.id, destino);
													evento.target.value = String(indice + 1);
												}
											}}
											onKeyDown={(evento) => {
												if (evento.key === "Enter") {
													evento.preventDefault();
													evento.currentTarget.blur();
												}
											}}
										/>
									</label>
									<button
										type="button"
										draggable={!ocupado}
										className="crm-drag-handle"
										disabled={ocupado}
										aria-label={`Arrastar foto ${indice + 1}; alternativamente altere a posição`}
										onDragStart={(evento) => {
											setArrastada(foto.id);
											evento.dataTransfer.effectAllowed = "move";
											evento.dataTransfer.setData("text/plain", foto.id);
										}}
										onDragEnd={() => setArrastada(null)}
									>
										⠿ Arrastar
									</button>
								</div>
								<div className="crm-media-actions">
									<button
										className={botao}
										disabled={ocupado || indice === 0}
										onClick={() => mover(foto.id, 0)}
									>
										Definir capa
									</button>
									<button
										className="crm-danger-button"
										disabled={ocupado}
										onClick={(evento) =>
											setExcluir({ ids: [foto.id], origem: evento.currentTarget, indice })
										}
									>
										Excluir
									</button>
								</div>
							</div>
						)}
					</article>
				))}
			</div>
			<AvisoGaleria
				mensagem={mensagem}
				falha={falha}
				onFechar={() => {
					setMensagem("");
					setFalha(null);
				}}
			/>
		</section>
	);
}
