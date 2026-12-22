const uuid = "[0-9a-fA-F-]{36}";

/** Rotas da API que o painel encaminha: método e caminho abaixo de `/api`, sem a barra inicial. */
export const ROTAS_API: readonly (readonly [string, RegExp])[] = [
	["POST", new RegExp(`^mapeamento/${uuid}/venda$`)],
	["GET", new RegExp(`^mapeamento/${uuid}/imoveis$`)],
	["PUT", new RegExp(`^mapeamento/${uuid}/imoveis$`)],
	["GET", /^mapeamento\/pins$/],
	["POST", /^mapeamento\/pins$/],
	["GET", /^mapeamento\/street-view$/],
	["POST", /^mapeamento\/street-view$/],
	["GET", /^mapeamento\/equipe$/],
	["DELETE", new RegExp(`^mapeamento/${uuid}$`)],
	["PUT", new RegExp(`^mapeamento/pins/${uuid}$`)],
	["DELETE", new RegExp(`^mapeamento/pins/${uuid}$`)],
	["GET", /^mapeamento$/],
	["POST", /^mapeamento$/],
	["GET", new RegExp(`^mapeamento/${uuid}/historico$`)],
	["POST", /^enderecos\/sugestoes$/],
	...["GET", "POST"].map((metodo): [string, RegExp] => [
		metodo,
		new RegExp(`^contatos/${uuid}/documentos$`),
	]),
	...["GET", "DELETE"].map((metodo): [string, RegExp] => [
		metodo,
		new RegExp(`^contatos/${uuid}/documentos/${uuid}$`),
	]),
	...["GET", "PUT", "DELETE"].map((metodo): [string, RegExp] => [
		metodo,
		new RegExp(`^contatos/${uuid}/foto$`),
	]),
	["GET", /^contatos-acessos$/],
	["GET", /^contratos\/modelo-base$/],
	...["GET", "PUT"].map((metodo): [string, RegExp] => [metodo, /^contratos\/proprios$/]),
	...["GET", "PUT"].map((metodo): [string, RegExp] => [metodo, /^contratos\/configuracao$/]),
	...["GET", "POST"].map((metodo): [string, RegExp] => [metodo, /^contratos$/]),
	...["GET", "PUT", "DELETE"].map((metodo): [string, RegExp] => [
		metodo,
		new RegExp(`^contratos/${uuid}$`),
	]),
	["GET", new RegExp(`^contratos/${uuid}/baixar/(pdf|docx)$`)],
	["GET", new RegExp(`^contratos/${uuid}/vistoria/[^/]+$`)],
	["POST", new RegExp(`^contratos/${uuid}/documentos$`)],
	["GET", new RegExp(`^contratos/${uuid}/documentos/${uuid}$`)],
	["DELETE", new RegExp(`^contratos/${uuid}/documentos/${uuid}$`)],
	["GET", new RegExp(`^contatos/${uuid}/conjuges$`)],
	["POST", /^geocodificacao$/],
	["GET", /^contatos$/],
	["GET", new RegExp(`^contatos/${uuid}$`)],
	["POST", new RegExp(`^contatos/${uuid}/(historico|vinculos|relacoes)$`)],
	["POST", new RegExp(`^arquivo/${uuid}/reabrir$`)],
	["GET", /^integracoes\/grupo-olx$/],
	["PUT", new RegExp(`^contatos/${uuid}$`)],
	["PUT", new RegExp(`^imoveis/${uuid}/fotos/${uuid}$`)],
	["POST", new RegExp(`^imoveis/${uuid}/fotos/remover$`)],
	["POST", new RegExp(`^imoveis/${uuid}/fechamento$`)],
	["GET", /^login\/config$/],
	["POST", /^esqueci-senha$/],
	["POST", /^redefinir-senha$/],
	["POST", /^login$/],
	["POST", /^logout$/],
	["GET", /^me$/],
	["GET", /^usuarios$/],
	["POST", /^usuarios$/],
	["PUT", new RegExp(`^usuarios/${uuid}$`)],
	["GET", /^opcoes-cadastro$/],
	["POST", /^contatos$/],
	["GET", /^arquivo$/],
	["POST", /^arquivo$/],
	...["GET", "PUT"].map((metodo): [string, RegExp] => [metodo, new RegExp(`^arquivo/${uuid}$`)]),
	["POST", new RegExp(`^imoveis/${uuid}/documentos$`)],
	...["GET", "DELETE"].map((metodo): [string, RegExp] => [
		metodo,
		new RegExp(`^documentos/${uuid}$`),
	]),
	["GET", /^imoveis$/],
	["POST", /^imoveis$/],
	["GET", /^caracteristicas$/],
	["GET", /^solicitacoes-edicao$/],
	["POST", new RegExp(`^solicitacoes-edicao/${uuid}/revisao$`)],
	["GET", new RegExp(`^fotos/${uuid}$`)],
	["POST", new RegExp(`^imoveis/${uuid}/fotos$`)],
	["PUT", new RegExp(`^imoveis/${uuid}/fotos/ordem$`)],
	["DELETE", new RegExp(`^imoveis/${uuid}/fotos/${uuid}$`)],
	...["GET", "PUT", "DELETE"].map((metodo): [string, RegExp] => [
		metodo,
		new RegExp(`^imoveis/${uuid}$`),
	]),
	["POST", new RegExp(`^imoveis/${uuid}/solicitacoes-exclusao$`)],
	["GET", /^solicitacoes-exclusao$/],
	["POST", new RegExp(`^solicitacoes-exclusao/${uuid}/revisao$`)],
];

/**
 * Whether a GET path answers with a file (photo or document) instead of JSON: the proxy then
 * streams the body with restrictive headers.
 *
 * @param caminho - Path below `/api`, without the leading slash.
 *
 * @returns True for files of properties, contacts and agreements.
 */
export function arquivoBinario(caminho: string): boolean {
	return (
		new RegExp(`^fotos/${uuid}$`).test(caminho) ||
		caminho.startsWith("documentos/") ||
		caminho === "contratos/modelo-base" ||
		new RegExp(
			`^contratos/${uuid}/(baixar/(pdf|docx)|vistoria/(pdf|xlsx)|documentos/${uuid})$`,
		).test(caminho) ||
		new RegExp(`^contatos/${uuid}/(foto|documentos/${uuid})$`).test(caminho)
	);
}

/**
 * Whether a GET path asks for a PDF that LibreOffice may need a while to produce: the proxy then
 * waits longer for the API.
 *
 * @param caminho - Path below `/api`, without the leading slash.
 * @param formato - Value of the `formato` query parameter.
 *
 * @returns True for agreement PDFs.
 */
export function pdfDeContrato(caminho: string, formato: string | null): boolean {
	return (
		new RegExp(`^contratos/${uuid}/(baixar|vistoria)/pdf$`).test(caminho) ||
		(new RegExp(`^contratos/${uuid}/documentos/${uuid}$`).test(caminho) && formato === "pdf")
	);
}
