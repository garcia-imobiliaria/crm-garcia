import type { Recusa } from "@/lib/envio-de-fotos";

/** O que deu errado na última ação da galeria. */
export interface FalhaGaleria {
	texto: string;

	/** Arquivos que não chegaram a ser enviados porque a conexão parou o envio. */
	faltam?: string[];
	recusadas?: Recusa[];

	/** Foto cujo título não foi salvo; salvá-lo depois tira esta falha da tela. */
	tituloDe?: string;

	/** A posição digitada não foi salva; salvar outra depois tira esta falha da tela. */
	daPosicao?: boolean;
}

/**
 * Result of the last action of the photo gallery. It sticks to the bottom of the screen while the
 * gallery is in view, and its live regions stay mounted so screen readers announce changes.
 *
 * @param props - Component props.
 * @param props.mensagem - Progress or success text.
 * @param props.falha - What went wrong, if anything.
 * @param props.onFechar - Dismisses both.
 *
 * @returns The rendered element.
 */
export default function AvisoGaleria({
	mensagem,
	falha,
	onFechar,
}: {
	mensagem: string;
	falha: FalhaGaleria | null;
	onFechar: () => void;
}) {
	return (
		<div className={mensagem || falha ? "crm-media-aviso" : undefined}>
			<div>
				<div role="status" className="text-(--texto-1447e6)">
					{mensagem}
				</div>
				<div role="alert" className="text-(--texto-bd0913)">
					{falha && (
						<>
							<p>{falha.texto}</p>
							{!!falha.faltam?.length && (
								<>
									<p>Faltam enviar:</p>
									<ul aria-label="Faltam enviar">
										{falha.faltam.map((nome, posicao) => (
											<li key={posicao}>{nome}</li>
										))}
									</ul>
								</>
							)}
							{!!falha.recusadas?.length && (
								<>
									<p>Recusadas:</p>
									<ul aria-label="Recusadas">
										{falha.recusadas.map((recusa, posicao) => (
											<li key={posicao}>
												{recusa.nome}: {recusa.motivo}
											</li>
										))}
									</ul>
								</>
							)}
						</>
					)}
				</div>
			</div>
			{(mensagem || falha) && (
				<button type="button" aria-label="Fechar aviso" onClick={onFechar}>
					×
				</button>
			)}
		</div>
	);
}
