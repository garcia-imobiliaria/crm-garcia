// Limite de consultas ao Google por usuário, numa janela de um minuto, na memória do processo.

/** Consultas de um usuário na janela atual. */
interface Janela {
	consultas: number;
	ate: number;
}

/**
 * Cria um limite de consultas por usuário e por minuto.
 *
 * @param maximo - Consultas aceitas por usuário em cada minuto.
 *
 * @returns Conta uma consulta do usuário; `false` quando o limite do minuto acabou.
 */
export function limitePorMinuto(maximo: number): (usuarioId: string) => boolean {
	const janelas = new Map<string, Janela>();
	return (usuarioId) => {
		const agora = Date.now();
		for (const [id, janela] of janelas) if (janela.ate <= agora) janelas.delete(id);
		const janela = janelas.get(usuarioId) ?? { consultas: 0, ate: agora + 60000 };
		if (janela.consultas >= maximo) return false;
		janela.consultas++;
		janelas.set(usuarioId, janela);
		return true;
	};
}
