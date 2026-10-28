import RecuperarSenhaForm from "@/app/components/RecuperarSenhaForm";

export const metadata = { title: "Recuperar senha | Garcia" };

/**
 * Page that asks for a password reset e-mail.
 *
 * @returns The page.
 */
export default function EsqueciSenha() {
	return <RecuperarSenhaForm />;
}
