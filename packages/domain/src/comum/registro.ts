/**
 * Valor de um campo próprio de um objeto, pelo nome. Para as listas de colunas montadas em tempo
 * de execução (campos do formulário, do Arquivo e dos portais), cujos nomes não são conhecidos
 * pelo tipo.
 *
 * @param registro - Objeto lido (linha do banco, dados complementares, corpo validado).
 * @param campo - Nome do campo.
 *
 * @returns O valor, ou `undefined` quando o campo não existe ou é herdado.
 */
export function campoDe(registro: object | null | undefined, campo: string): unknown {
	if (!registro || !Object.hasOwn(registro, campo)) return undefined;
	const valor: unknown = Reflect.get(registro, campo);
	return valor;
}
