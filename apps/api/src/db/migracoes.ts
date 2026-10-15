/**
 * Migrações registradas no banco que não existem no repositório. Qualquer uma indica que o banco
 * seguiu outro histórico (por exemplo, a antiga branch `main` com `sql/014`–`021`), e aplicar as
 * migrações daqui por cima falharia ou deixaria um schema misturado.
 *
 * @param aplicadas - Arquivos registrados em `schema_migrations`.
 * @param arquivos - Arquivos de migração presentes no repositório.
 *
 * @returns Os arquivos desconhecidos, em ordem.
 */
export function migracoesDesconhecidas(aplicadas: string[], arquivos: string[]): string[] {
	const conhecidas = new Set(arquivos);
	return aplicadas.filter((arquivo) => !conhecidas.has(arquivo)).sort();
}
