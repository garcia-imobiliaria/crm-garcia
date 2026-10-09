import LoginForm from "@/app/components/LoginForm";
import { API_URL } from "@/lib/api-server";
import type { ConfigLogin } from "@/lib/tipos";
import type { Resposta } from "@crm/shared";

export const metadata = { title: "Entrar | Garcia Negócios Imobiliários" };

export default async function PaginaLogin() {
	let config: ConfigLogin = {
		pronto: false,
		termos: null,
		privacidade: null,
		versao: "pendente",
		recuperacao: "/esqueci-senha",
	};
	try {
		const resposta = await fetch(`${API_URL}/api/login/config`, {
			cache: "no-store",
			signal: AbortSignal.timeout(8000),
		});
		if (resposta.ok)
			config = ((await resposta.json()) as Resposta<ConfigLogin>).dados as ConfigLogin;
		else config.erro = "O serviço de acesso está indisponível. Tente novamente em instantes.";
	} catch {
		config.erro = "Não foi possível conectar ao serviço de acesso. Tente novamente em instantes.";
	}
	return <LoginForm config={config} />;
}
