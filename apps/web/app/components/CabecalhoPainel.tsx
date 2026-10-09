import { obterUsuario, buscarApi } from "@/lib/api-server";

import MenuPainel from "./MenuPainel";
export default async function CabecalhoPainel() {
	const usuario = await obterUsuario();
	const [pedidos, exclusoes] = ["administrador", "gerente", "corretor"].includes(usuario.perfil)
		? await Promise.all([
				buscarApi<{ total?: number }>("/solicitacoes-edicao"),
				buscarApi<{ total?: number }>("/solicitacoes-exclusao"),
			])
		: [];
	return (
		<>
			<MenuPainel
				usuario={usuario}
				perfil={usuario.perfil}
				pendentes={pedidos?.total || 0}
				exclusoes={exclusoes?.total || 0}
			/>
			<header className="crm-topbar" aria-hidden="true" />
		</>
	);
}
