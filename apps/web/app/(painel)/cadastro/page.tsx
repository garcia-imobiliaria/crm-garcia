import { registrationLinkListResponse, registrationSubmissionListResponse } from "@crm/shared";

import EnvioRevisao from "@/app/components/cadastro/EnvioRevisao";
import ListaLinksFicha from "@/app/components/cadastro/ListaLinksFicha";
import NovoLinkFicha from "@/app/components/cadastro/NovoLinkFicha";
import { buscarApiObrigatoria, exigirPerfil } from "@/lib/api-server";

export const metadata = { title: "Cadastro | Garcia Negócios Imobiliários" };

/**
 * Fichas cadastrais: links to send to clients, and the envios they sent back for review.
 *
 * @returns The page.
 */
export default async function Cadastro() {
	const usuario = await exigirPerfil(["administrador", "gerente", "corretor"]);
	const [links, envios] = await Promise.all([
		buscarApiObrigatoria("/cadastro/links", registrationLinkListResponse),
		buscarApiObrigatoria("/cadastro/envios", registrationSubmissionListResponse),
	]);
	const gestao = usuario.perfil !== "corretor";
	return (
		<main className="p-4 sm:p-8 bg-(--fundo-f9fafb) min-h-screen">
			<h1 className="text-2xl font-bold mb-2">Cadastro</h1>
			<p className="text-(--texto-4a5565) mb-5">
				Envie um link ao cliente para ele preencher a ficha cadastral e anexar os documentos.{" "}
				{gestao ?
					"Revise os envios e resolva duplicidades de contatos."
				:	"Você vê só os links que criou e os envios deles."}
			</p>
			<p className="text-(--texto-4a5565) mb-5">
				Link do fiador: depois que o locatário enviar a ficha, abra o envio dele em Envios (mais
				abaixo) e use &quot;Criar link do fiador&quot;. O link já nasce ligado a esse locatário.
			</p>
			<NovoLinkFicha />
			<h2 className="text-xl font-semibold mt-8 mb-2">Links</h2>
			<ListaLinksFicha links={links.dados} />
			<h2 className="text-xl font-semibold mt-8 mb-2">Envios</h2>
			{!envios.dados.length && <p>Nenhum envio ainda.</p>}
			<div className="grid gap-4 lg:grid-cols-2">
				{envios.dados.map((envio) => (
					<EnvioRevisao key={envio.id} envio={envio} gestao={gestao} />
				))}
			</div>
		</main>
	);
}
