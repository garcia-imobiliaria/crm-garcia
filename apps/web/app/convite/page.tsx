import RecuperarSenhaForm from "@/app/components/RecuperarSenhaForm";
import { temaAtual } from "@/lib/tema-servidor";

export const metadata = { title: "Convite | Garcia", referrer: "no-referrer" };

/**
 * Page where an invited person creates their password, from the link in the invitation e-mail.
 *
 * @returns The page, in the colour theme chosen in this browser.
 */
export default async function Convite() {
	return (
		<div className="contents" data-tema={await temaAtual()}>
			<RecuperarSenhaForm etapa="convite" />
		</div>
	);
}
