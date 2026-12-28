/**
 * Rotas que ficam fora do painel (sem menu lateral): telas de acesso, o site público, o proxy
 * da API, as bandeiras e a visualização do PDF de um contrato, que ocupa a tela inteira.
 */
const ROTAS_FORA_DO_PAINEL = [
	"login/",
	"esqueci-senha/",
	"redefinir-senha/",
	"convite/",
	"site/",
	"cadastro/publico/",
	"api/",
	"flags/",
	"contratos/[id]/visualizar/",
	"prototipo/",
];

/**
 * Confere a estrutura de `app/` que mantém o menu lateral montado entre navegações: toda página
 * do painel fica no grupo `(painel)`, cujo layout desenha o menu, e nenhum carregamento fica na
 * raiz, onde substituiria o menu junto com a página.
 *
 * @param arquivos - Caminhos relativos a `app/`, separados por `/`.
 *
 * @returns Um texto por problema encontrado; vazio quando a estrutura está certa.
 */
export function problemasDeEstrutura(arquivos: string[]): string[] {
	const problemas: string[] = [];
	for (const arquivo of arquivos) {
		if (arquivo === "loading.tsx") {
			problemas.push(
				`${arquivo}: carregamento na raiz substitui o menu lateral; use app/(painel)/loading.tsx.`,
			);
		}
		const pagina = arquivo === "page.tsx" || arquivo.endsWith("/page.tsx");
		if (
			pagina &&
			!arquivo.startsWith("(painel)/") &&
			!ROTAS_FORA_DO_PAINEL.some((rota) => arquivo.startsWith(rota))
		) {
			problemas.push(
				`${arquivo}: página fora de app/(painel)/; o menu lateral só persiste dentro do grupo.`,
			);
		}
	}
	return problemas;
}
