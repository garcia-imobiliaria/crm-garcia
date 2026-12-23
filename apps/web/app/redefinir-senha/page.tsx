import RecuperarSenhaForm from "@/app/components/RecuperarSenhaForm";
import { temaAtual } from "@/lib/tema-servidor";

export const metadata = { title: "Nova senha | Garcia", referrer: "no-referrer" };

/**
 * Page that sets a new password from the reset e-mail.
 *
 * @returns The page, in the colour theme chosen in this browser.
 */
export default async function RedefinirSenha() {
	return (
		<div className="contents" data-tema={await temaAtual()}>
			<RecuperarSenhaForm etapa="redefinir" />
		</div>
	);
}
