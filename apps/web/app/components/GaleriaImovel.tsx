"use client";

import Image from "next/image";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";

import { galleryAnswer } from "@crm/shared";

import AvisoGaleria from "./AvisoGaleria";
import ConfirmarExclusaoFotos from "./ConfirmarExclusaoFotos";
import { mensagemDeErro } from "./tipos";

import type { ChangeEvent } from "react";

import type { Foto } from "@/lib/tipos";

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
	const [enviando, setOcupado] = useState(false);
	const [atualizando, iniciarAtualizacao] = useTransition();
	const ocupado = enviando || atualizando;
	const [mensagem, setMensagem] = useState("");
	const [erro, setErro] = useState("");
	const [excluir, setExcluir] = useState<Exclusao | null>(null);
	const [selecao, setSelecao] = useState<string[]>([]),
		[arrastada, setArrastada] = useState<number | null>(null);
	const selecionadas = selecao.filter((id) => fotos.some((foto) => foto.id === id));
	const botao =
		"rounded border border-(--borda-d1d5dc) bg-(--fundo-ffffff) px-2 py-1 text-sm disabled:opacity-40";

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

	async function executar(acao: () => Promise<unknown>, sucesso: string) {
		if (ocupado) return;
		setOcupado(true);
		setMensagem("");
		setErro("");
		await naFila(async () => {
			try {
				await acao();
				setMensagem(sucesso);
				setSelecao([]);
			} catch (falha) {
				setMensagem("");
				setErro(mensagemDeErro(falha, "Não foi possível concluir."));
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
			} catch (falha) {
				setErro(`O título não foi salvo: ${mensagemDeErro(falha)}`);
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
			throw new Error(resposta.ok ? "o servidor deu uma resposta inesperada." : codigo);
		if (!resposta.ok || !corpo.data.sucesso)
			throw new Error(("mensagem" in corpo.data && corpo.data.mensagem) || codigo);
		return corpo.data;
	}
	async function enviar(evento: ChangeEvent<HTMLInputElement>) {
		const selecionadas = Array.from(evento.target.files ?? []);
		evento.target.value = "";
		if (!selecionadas.length) return;
		if (
			selecionadas.some(
				(foto) =>
					!["image/jpeg", "image/png", "image/webp"].includes(foto.type) ||
					foto.size > 10 * 1024 * 1024 ||
					!foto.size,
			)
		) {
			setErro("Selecione fotos JPEG, PNG ou WebP de até 10 MB cada.");
			return;
		}
		if (fotos.length + selecionadas.length > 60) {
			setErro("O limite é de 60 fotos por imóvel.");
			return;
		}
		let enviadas = 0;
		await executar(async () => {
			try {
				for (const foto of selecionadas) {
					setMensagem(`Enviando ${enviadas + 1} de ${selecionadas.length}…`);
					await chamar(`/api/imoveis/${id}/fotos`, {
						method: "POST",
						headers: { "Content-Type": foto.type },
						body: foto,
					});
					enviadas++;
				}
			} catch (falha) {
				const motivo =
					falha instanceof Error && falha.name === "TimeoutError" ? "o envio passou de 60 segundos."
					: falha instanceof TypeError ? "a conexão com o servidor caiu."
					: mensagemDeErro(falha, "a conexão com o servidor caiu.");
				throw new Error(
					`Envio interrompido: ${String(enviadas)} de ${String(selecionadas.length)} fotos confirmadas. Motivo: ${motivo} Confira a galeria antes de tentar novamente.`,
					{ cause: falha },
				);
			}
		}, `${selecionadas.length} foto(s) adicionada(s).`);
	}
	function mover(indice: number, destino: number) {
		if (!Number.isInteger(destino) || destino < 0 || destino >= fotos.length) {
			setErro(`Informe uma posição entre 1 e ${fotos.length}.`);
			return;
		}
		if (indice === destino) return;
		const ids = fotos.map((foto) => foto.id);
		ids.splice(destino, 0, ids.splice(indice, 1)[0]);
		void executar(
			() =>
				chamar(`/api/imoveis/${id}/fotos/ordem`, {
					method: "PUT",
					headers: { "Content-Type": "application/json" },
					body: JSON.stringify({ ids }),
				}),
			"Ordem e capa atualizadas.",
		);
	}

	function remover(ids: string[]) {
		void executar(
			() =>
				chamar(`/api/imoveis/${id}/fotos/remover`, {
					method: "POST",
					headers: { "Content-Type": "application/json" },
					body: JSON.stringify({ ids }),
				}),
			"Fotos removidas.",
		);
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
							disabled={ocupado || fotos.length >= 60}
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
							disabled={ocupado || fotos.length >= 60}
							onChange={enviar}
						/>
					</>
				)}
			</div>
			{podeEditar && (
				<p className="mb-4 text-sm text-(--texto-6a7282)">
					Até 60 fotos, com 10 MB cada. A primeira foto é a capa. Salve o cadastro antes de
					adicionar fotos a um novo imóvel.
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
							if (arrastada !== null && podeEditar && !ocupado) mover(arrastada, indice);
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
													mover(indice, Number(evento.target.value) - 1);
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
											setArrastada(indice);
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
										onClick={() => mover(indice, 0)}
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
				erro={erro}
				onFechar={() => {
					setMensagem("");
					setErro("");
				}}
			/>
		</section>
	);
}
