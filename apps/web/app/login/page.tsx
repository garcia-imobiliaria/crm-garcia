import LoginForm from "@/app/components/LoginForm";
import { buscarApiPublica } from "@/lib/api-server";
import { loginConfig, loginConfigResponse, type LoginConfig } from "@crm/shared";

export const metadata = { title: "Entrar | Garcia Negócios Imobiliários" };

/** Login page: loads the public legal links and availability of password reset from the API. */
export default async function PaginaLogin() {
	const semConfiguracao: LoginConfig = loginConfig.parse({
		pronto: false,
		termos: null,
		privacidade: null,
		versao: "pendente",
		recuperacao: "/esqueci-senha",
	});
	let config: LoginConfig = semConfiguracao;
	try {
		config = (await buscarApiPublica("/login/config", loginConfigResponse)).dados;
	} catch {
		config = {
			...semConfiguracao,
			erro: "O serviço de acesso está indisponível. Tente novamente em instantes.",
		};
	}
	return <LoginForm config={config} />;
}
