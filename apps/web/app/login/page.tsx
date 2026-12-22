import { loginConfigResponse } from "@crm/shared";

import LoginForm from "@/app/components/LoginForm";
import { buscarApiPublica, ErroConexaoApi } from "@/lib/api-server";
import { temaAtual } from "@/lib/tema-servidor";

import type { LoginConfig } from "@crm/shared";

export const metadata = { title: "Entrar | Garcia Negócios Imobiliários" };

/**
 * Login page: loads the public legal links and availability of password reset from the API.
 *
 * @returns The login form with the configuration (or the reason it could not be loaded).
 */
export default async function PaginaLogin() {
	const semConfiguracao: LoginConfig = {
		pronto: false,
		termos: null,
		privacidade: null,
		versao: "pendente",
		recuperacao: "/esqueci-senha",
	};
	let config: LoginConfig = semConfiguracao;
	try {
		config = (await buscarApiPublica("/login/config", loginConfigResponse)).dados;
	} catch (erro) {
		config = {
			...semConfiguracao,
			erro:
				erro instanceof ErroConexaoApi ?
					"Não foi possível conectar ao serviço de acesso. Tente novamente em instantes."
				:	"O serviço de acesso está indisponível. Tente novamente em instantes.",
		};
	}
	return (
		<div className="contents" data-tema={await temaAtual()}>
			<LoginForm config={config} />
		</div>
	);
}
