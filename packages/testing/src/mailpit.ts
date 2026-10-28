import * as z from "zod";

const searchResult = z.object({ messages: z.array(z.object({ ID: z.string() })) });
const message = z.object({
	ID: z.string(),
	Subject: z.string(),
	Text: z.string(),
	HTML: z.string(),
});

/** An e-mail captured by Mailpit. */
export type CapturedMessage = z.infer<typeof message>;

const esperar = (milliseconds: number) =>
	new Promise((resolve) => setTimeout(resolve, milliseconds));

/**
 * Base URL of the Mailpit HTTP API used by the tests.
 *
 * @returns `MAILPIT_URL`, or the local compose default.
 */
function mailpitUrl(): string {
	return process.env.MAILPIT_URL ?? `http://127.0.0.1:${process.env.CRM_MAIL_UI_PORT ?? "8025"}`;
}

/**
 * Waits for the newest e-mail sent to an address and returns it.
 *
 * @param address - Recipient address; use a unique one per test.
 * @param options - Polling options.
 * @param options.after - Id of a message already read; waits for a newer one instead of returning it.
 * @param options.timeoutMs - How long to poll.
 *
 * @returns The newest message to `address`.
 */
export async function latestMessageTo(
	address: string,
	{ after, timeoutMs = 5000 }: { after?: string; timeoutMs?: number } = {},
): Promise<CapturedMessage> {
	const limite = Date.now() + timeoutMs;
	const base = mailpitUrl();
	for (;;) {
		const busca = await fetch(`${base}/api/v1/search?query=${encodeURIComponent(`to:${address}`)}`);
		if (busca.ok) {
			const { messages } = searchResult.parse(await busca.json());
			const primeira = messages[0];
			if (primeira && primeira.ID !== after) {
				const resposta = await fetch(`${base}/api/v1/message/${primeira.ID}`);
				return message.parse(await resposta.json());
			}
		}
		if (Date.now() > limite)
			throw new Error(`Nenhum e-mail para ${address} em ${String(timeoutMs)} ms.`);
		await esperar(200);
	}
}

/**
 * Whether Mailpit answers, so the stack setup can fail early with a clear message.
 *
 * @returns True when the Mailpit API is reachable.
 */
export async function mailpitAvailable(): Promise<boolean> {
	try {
		return (await fetch(`${mailpitUrl()}/api/v1/info`)).ok;
	} catch {
		return false;
	}
}
