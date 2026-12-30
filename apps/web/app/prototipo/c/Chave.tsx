import Image from "next/image";
import Link from "next/link";

import { foto, preco, titulo } from "../dados";

import estilo from "./c.module.css";

import type { ImovelExemplo } from "../dados";

/** Etiqueta de chave pendurada no quadro: código, foto, título e preço. */
export default function Chave({ imovel }: { imovel: ImovelExemplo }) {
	return (
		<Link className={estilo.chave} href={`/prototipo/c/imovel/${imovel.cod}`}>
			<span className={estilo.numero}>
				<span>Chave</span> {imovel.cod}
			</span>
			<Image
				src={foto(imovel.fotos[0])}
				alt=""
				width={480}
				height={400}
				sizes="(max-width: 700px) 60vw, 280px"
				loading="eager"
			/>
			<b>{titulo(imovel)}</b>
			<span>{preco(imovel)}</span>
		</Link>
	);
}
