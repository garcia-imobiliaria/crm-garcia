import Image from "next/image";
import Link from "next/link";

import { foto, medidas, preco, titulo } from "../dados";

import estilo from "./a.module.css";

import type { ImovelExemplo } from "../dados";

/** Imóvel da lista: foto com o preço na placa. */
export default function Cartao({ imovel, cedo }: { imovel: ImovelExemplo; cedo?: boolean }) {
	return (
		<Link className={estilo.cartao} href={`/prototipo/a/imovel/${imovel.cod}`}>
			<div>
				<Image
					src={foto(imovel.fotos[0])}
					alt=""
					fill
					sizes="(max-width: 700px) 100vw, 640px"
					loading={cedo ? "eager" : "lazy"}
				/>
				<strong data-negocio={imovel.negocio}>{preco(imovel)}</strong>
			</div>
			<h3>{titulo(imovel)}</h3>
			<p>{medidas(imovel).join(", ")}</p>
			{imovel.edificio && <p className={estilo.edificio}>{imovel.edificio}</p>}
		</Link>
	);
}
