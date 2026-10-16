import { PERFIS } from "@crm/shared";
import { emailTeste, encodeSessions, presente, SENHA_TESTE, StackClient } from "@crm/testing";

import type { FullConfig } from "@playwright/test";

import type { Perfil } from "@crm/shared";

/**
 * Entra uma vez com cada conta de teste e entrega as sessões aos workers pelo ambiente. O
 * limitador de login da API é por IP (20 por 15 minutos): sem isto, cada worker novo (e há um
 * por projeto e um após cada falha) repetiria os logins e uma falha viraria dezenas.
 *
 * @param config - Configuração do Playwright, de onde vem a URL do painel.
 */
export default async function globalSetup(config: FullConfig): Promise<void> {
	const baseURL = presente(config.projects[0]?.use.baseURL, "baseURL");
	const cliente = new StackClient(baseURL);
	const cookies: Partial<Record<Perfil, string>> = {};
	for (const perfil of PERFIS) {
		const sessao = await cliente.login(emailTeste(perfil), SENHA_TESTE);
		cookies[perfil] = presente(sessao.cookie, `cookie de ${perfil}`);
	}
	process.env.E2E_SESSIONS = encodeSessions(cookies);
}
