import Image from "next/image";
import Link from "next/link";

import { foto, medidas, preco, titulo } from "../dados";

import estilo from "./b.module.css";

import type { ImovelExemplo } from "../dados";

/** Imóvel da lista: foto larga e texto ao lado. */
export default function Cartao({ imovel }: { imovel: ImovelExemplo }) {
	return (
		<Link className={estilo.cartao} href={`/prototipo/b/imovel/${imovel.cod}`}>
			<Image
				src={foto(imovel.fotos[0])}
				alt=""
				width={900}
				height={675}
				sizes="(max-width: 700px) 100vw, 600px"
			/>
			<div>
				<h3>{titulo(imovel)}</h3>
				<p>{medidas(imovel).join(", ")}</p>
				<strong>{preco(imovel)}</strong>
			</div>
		</Link>
	);
}
