// Porta local que repassa conexões TCP a outro host. Usado pela CI em contêiner, onde o Mailpit é
// o serviço `mail`: o envio sem TLS só vale para a própria máquina (`smtpLocal`), e a regra fica.
import net from "node:net";

/** Encaminhador em execução. */
export interface Encaminhador {
	/** Porta em 127.0.0.1 que repassa ao destino. */
	porta: number;
	/** Para de aceitar conexões e derruba as abertas. */
	fechar: () => Promise<void>;
}

/**
 * Abre uma porta livre em 127.0.0.1 que repassa cada conexão, nos dois sentidos, ao destino.
 *
 * @param destino - Host e porta para onde repassar.
 * @returns O encaminhador pronto.
 */
export async function encaminharTcp(destino: {
	host: string;
	port: number;
}): Promise<Encaminhador> {
	const abertas = new Set<net.Socket>();
	const servidor = net.createServer((entrada) => {
		const saida = net.connect(destino);
		for (const socket of [entrada, saida]) {
			abertas.add(socket);
			socket.once("close", () => abertas.delete(socket));
		}
		entrada.once("error", () => saida.destroy());
		saida.once("error", () => entrada.destroy());
		entrada.once("close", () => saida.destroy());
		saida.once("close", () => entrada.destroy());
		entrada.pipe(saida);
		saida.pipe(entrada);
	});
	await new Promise<void>((resolve) => servidor.listen(0, "127.0.0.1", resolve));
	return {
		porta: (servidor.address() as net.AddressInfo).port,
		fechar: async () => {
			const fechado = new Promise<void>((resolve) => servidor.close(() => resolve()));
			for (const socket of abertas) socket.destroy();
			await fechado;
		},
	};
}
