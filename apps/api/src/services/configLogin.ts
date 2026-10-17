import { createHash } from "node:crypto";

function linkSeguro(valor: string | undefined, permitirEmail = false): string | null {
	if (!valor) return null;
	try {
		const url = new URL(valor);
		if (url.username || url.password || valor.length > 2048) return null;
		return ["https:", ...(permitirEmail ? ["mailto:"] : [])].includes(url.protocol) ?
				url.href
			:	null;
	} catch {
		return null;
	}
}

/** Links legais do login e a versão a aceitar; `pendente` enquanto termos, privacidade ou revisão não estão configurados. */
function configLogin() {
	const termos = linkSeguro(process.env.LOGIN_TERMOS_URL);
	const privacidade = linkSeguro(process.env.LOGIN_PRIVACIDADE_URL);
	const revisao = process.env.LOGIN_LEGAL_REVISAO?.trim();
	const pronto = Boolean(termos && privacidade && revisao);
	return {
		termos,
		privacidade,
		versao:
			pronto ?
				createHash("sha256")
					.update(JSON.stringify([termos, privacidade, revisao]))
					.digest("hex")
			:	"pendente",
		pronto,
		recuperacao: "/esqueci-senha",
	};
}
export { configLogin };
