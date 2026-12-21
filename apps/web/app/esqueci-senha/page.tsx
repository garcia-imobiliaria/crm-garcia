import RecuperarSenhaForm from "@/app/components/RecuperarSenhaForm";
import { temaAtual } from "@/lib/tema-servidor";

export const metadata = { title: "Recuperar senha | Garcia" };

/**
 * Page that asks for a password reset e-mail.
 *
 * @returns The page, in the colour theme chosen in this browser.
 */
export default async function EsqueciSenha() {
	return (
		<div className="contents" data-tema={await temaAtual()}>
			<RecuperarSenhaForm />
		</div>
	);
}
