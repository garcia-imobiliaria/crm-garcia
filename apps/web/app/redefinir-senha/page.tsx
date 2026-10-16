import RecuperarSenhaForm from "@/app/components/RecuperarSenhaForm";

export const metadata = { title: "Nova senha | Garcia", referrer: "no-referrer" };

/**
 * Page that sets a new password from the reset e-mail.
 *
 * @returns The page.
 */
export default function RedefinirSenha() {
	return <RecuperarSenhaForm redefinir />;
}
