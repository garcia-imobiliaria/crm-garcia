"use client";

import Image from "next/image";
import { useEffect, useRef, useState } from "react";

import { CONTACT_PHOTO_MAX_BYTES } from "@crm/shared";

import { mensagemDeErro } from "./tipos";

/** Frame of the crop, in CSS pixels (3:4, like the photo on the contact file). */
const QUADRO = { w: 240, h: 320 };

/** Size of the saved photo, in pixels. */
const SAIDA = { w: 600, h: 800 };

/**
 * Dialog that frames a contact photo by dragging and zooming, and returns a 600×800 JPEG.
 * Cancelling keeps the previous photo.
 *
 * @param props - Component props.
 * @param props.imagem - Object URL of the chosen image.
 * @param props.onConfirmar - Receives the framed photo.
 * @param props.onCancelar - Closes without changing the photo.
 *
 * @returns The rendered element.
 */
export default function EnquadrarFotoContato({
	imagem,
	onConfirmar,
	onCancelar,
}: {
	imagem: string;
	onConfirmar: (foto: File) => void;
	onCancelar: () => void;
}) {
	const dialog = useRef<HTMLDialogElement>(null),
		img = useRef<HTMLImageElement>(null),
		drag = useRef<{ x: number; y: number; pos: { x: number; y: number } } | null>(null);
	const [dim, setDim] = useState<{ w: number; h: number } | null>(null),
		[zoom, setZoom] = useState(1),
		[pos, setPos] = useState({ x: 0, y: 0 }),
		[erro, setErro] = useState(""),
		[busy, setBusy] = useState(false);
	useEffect(() => {
		const dialogo = dialog.current;
		if (dialogo && !dialogo.open) dialogo.showModal();
		return () => {
			dialogo?.close();
		};
	}, []);
	const base = dim ? Math.max(QUADRO.w / dim.w, QUADRO.h / dim.h) : 1,
		escala = base * zoom;
	// Mantém a imagem cobrindo todo o quadro.
	const limitar = (posicao: { x: number; y: number }, escala = zoom) => {
		const folgaHorizontal = Math.max(0, ((dim?.w ?? QUADRO.w) * base * escala - QUADRO.w) / 2),
			folgaVertical = Math.max(0, ((dim?.h ?? QUADRO.h) * base * escala - QUADRO.h) / 2);
		return {
			x: Math.max(-folgaHorizontal, Math.min(folgaHorizontal, posicao.x)),
			y: Math.max(-folgaVertical, Math.min(folgaVertical, posicao.y)),
		};
	};
	async function aplicar() {
		const imagemCarregada = img.current;
		if (!dim || !imagemCarregada) return;
		setBusy(true);
		try {
			const canvas = document.createElement("canvas");
			canvas.width = SAIDA.w;
			canvas.height = SAIDA.h;
			const ctx = canvas.getContext("2d");
			if (!ctx) throw new Error("Não foi possível preparar a foto. Tente outra imagem.");
			ctx.fillStyle = "#fff";
			ctx.fillRect(0, 0, SAIDA.w, SAIDA.h);
			ctx.drawImage(
				imagemCarregada,
				dim.w / 2 - (QUADRO.w / 2 + pos.x) / escala,
				dim.h / 2 - (QUADRO.h / 2 + pos.y) / escala,
				QUADRO.w / escala,
				QUADRO.h / escala,
				0,
				0,
				SAIDA.w,
				SAIDA.h,
			);
			const blob = await new Promise<Blob | null>((resolve) => {
				canvas.toBlob(resolve, "image/jpeg", 0.92);
			});
			if (!blob || blob.size > CONTACT_PHOTO_MAX_BYTES)
				throw new Error("Não foi possível preparar a foto. Tente outra imagem.");
			onConfirmar(new File([blob], "foto-contato.jpg", { type: "image/jpeg" }));
		} catch (falha) {
			setErro(mensagemDeErro(falha));
		} finally {
			setBusy(false);
		}
	}
	return (
		<dialog
			ref={dialog}
			className="crm-photo-crop"
			aria-labelledby="crm-crop-title"
			onCancel={(evento) => {
				evento.preventDefault();
				if (!busy) onCancelar();
			}}
		>
			<h2 id="crm-crop-title">Centralizar foto</h2>
			<p>Arraste a foto para enquadrar o rosto.</p>
			<div
				className="crm-photo-crop-frame"
				onPointerDown={(evento) => {
					evento.currentTarget.setPointerCapture(evento.pointerId);
					drag.current = { x: evento.clientX, y: evento.clientY, pos };
				}}
				onPointerMove={(evento) => {
					const inicio = drag.current;
					if (inicio)
						setPos(
							limitar({
								x: inicio.pos.x + evento.clientX - inicio.x,
								y: inicio.pos.y + evento.clientY - inicio.y,
							}),
						);
				}}
				onPointerUp={() => {
					drag.current = null;
				}}
				onPointerCancel={() => {
					drag.current = null;
				}}
			>
				{/* Imagem local (object URL): sem otimização do Next. */}
				<Image
					ref={img}
					unoptimized
					draggable={false}
					src={imagem}
					width={dim?.w ?? QUADRO.w}
					height={dim?.h ?? QUADRO.h}
					alt="Prévia do recorte"
					onLoad={(evento) =>
						setDim({ w: evento.currentTarget.naturalWidth, h: evento.currentTarget.naturalHeight })
					}
					onError={() => setErro("Não foi possível abrir a imagem.")}
					style={
						dim ?
							{
								width: dim.w * escala,
								height: dim.h * escala,
								left: QUADRO.w / 2 - (dim.w * escala) / 2 + pos.x,
								top: QUADRO.h / 2 - (dim.h * escala) / 2 + pos.y,
							}
						:	{ visibility: "hidden" }
					}
				/>
			</div>
			<label>
				Zoom
				<input
					type="range"
					min="1"
					max="3"
					step="0.01"
					value={zoom}
					onChange={(evento) => {
						const novaEscala = Number(evento.target.value);
						setZoom(novaEscala);
						setPos(limitar(pos, novaEscala));
					}}
				/>
			</label>
			{erro && <p role="alert">{erro}</p>}
			<div className="crm-contact-editor-actions">
				<button
					type="button"
					className="crm-primary"
					disabled={!dim || busy}
					onClick={() => void aplicar()}
				>
					Usar foto
				</button>
				<button type="button" className="crm-secondary" disabled={busy} onClick={onCancelar}>
					Cancelar
				</button>
			</div>
		</dialog>
	);
}
