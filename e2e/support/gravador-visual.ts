import { expect } from "@playwright/test";

import type { Page, Request } from "@playwright/test";

import type { GravacaoVisual } from "@crm/testing";

/** Wait added to every response of the application, so each part of a page arrives on its own. */
const ATRASO_MS = 250;

/** Longest wait for a page to answer. */
const PRAZO_MS = 15_000;

/** How long the page must go without requests to count as loaded. */
const CALMA_MS = 400;

declare global {
	interface Window {
		gravacaoVisual?: GravacaoVisual;
	}
}

/**
 * Runs in the browser: notes, at every frame, the content on screen and how much of it is light,
 * plus the layout shifts. Opening another page (a new path) starts the recording over.
 */
function gravarNaPagina(): void {
	const CONTEUDO = "main :is(h1, h2, h3, a, button, li, tr, article, img, label)";
	const COLUNAS = 12;
	const LINHAS = 8;
	const tela = document.createElement("canvas").getContext("2d", { willReadFrequently: true });
	const luminancias = new Map<string, number | null>();
	// The canvas turns any CSS colour (rgb, oklch, color-mix) into channels.
	const luminancia = (cor: string): number | null => {
		const conhecida = luminancias.get(cor);
		if (conhecida !== undefined) return conhecida;
		if (tela === null) return null;
		tela.clearRect(0, 0, 1, 1);
		tela.fillStyle = cor;
		tela.fillRect(0, 0, 1, 1);
		const [vermelho = 0, verde = 0, azul = 0, opaco = 0] = tela.getImageData(0, 0, 1, 1).data;
		const valor = opaco < 200 ? null : (0.2126 * vermelho + 0.7152 * verde + 0.0722 * azul) / 255;
		luminancias.set(cor, valor);
		return valor;
	};
	const fundoClaro = (horizontal: number, vertical: number): boolean => {
		let elemento = document.elementFromPoint(horizontal, vertical);
		if (elemento?.closest("img, video, canvas, svg")) return false;
		while (elemento) {
			const valor = luminancia(getComputedStyle(elemento).backgroundColor);
			if (valor !== null) return valor > 0.6;
			elemento = elemento.parentElement;
		}
		return false;
	};
	const descrever = (alvo: Node | null | undefined): string => {
		const elemento = alvo instanceof Element ? alvo : alvo?.parentElement;
		if (!elemento) return "elemento removido";
		return [elemento.tagName.toLowerCase(), ...elemento.classList].slice(0, 3).join(".");
	};

	let caminho = "";
	let inicio = 0;
	let anterior = "";
	const quadro = () => {
		if (location.pathname !== caminho) {
			caminho = location.pathname;
			inicio = performance.now();
			anterior = "";
			window.gravacaoVisual = { quadros: [], deslocamentos: [] };
		}
		const itens: Record<string, number> = {};
		for (const elemento of Array.from(document.querySelectorAll<HTMLElement>(CONTEUDO))) {
			const caixa = elemento.getBoundingClientRect();
			const largura = Math.min(caixa.right, innerWidth) - Math.max(caixa.left, 0);
			const altura = Math.min(caixa.bottom, innerHeight) - Math.max(caixa.top, 0);
			if (largura <= 0 || altura <= 0) continue;
			if (!elemento.checkVisibility({ opacityProperty: true, visibilityProperty: true })) continue;
			const texto = (elemento.getAttribute("src") ?? elemento.textContent).trim();
			if (!texto) continue;
			const nome = `${elemento.tagName.toLowerCase()} ${texto.slice(0, 60)}`;
			itens[nome] = (largura * altura) / (innerWidth * innerHeight);
		}
		let claros = 0;
		for (let coluna = 0; coluna < COLUNAS; coluna++)
			for (let linha = 0; linha < LINHAS; linha++)
				if (
					fundoClaro(
						((coluna + 0.5) * innerWidth) / COLUNAS,
						((linha + 0.5) * innerHeight) / LINHAS,
					)
				)
					claros++;
		const claro = claros / (COLUNAS * LINHAS);
		const atual = `${Object.keys(itens).join("\n")}|${String(claro)}`;
		if (atual !== anterior) {
			anterior = atual;
			window.gravacaoVisual?.quadros.push({ tempo: performance.now() - inicio, itens, claro });
		}
		requestAnimationFrame(quadro);
	};
	requestAnimationFrame(quadro);

	new PerformanceObserver((lista) => {
		for (const entrada of lista.getEntries()) {
			const { value, sources } = entrada as PerformanceEntry & {
				value: number;
				sources: { node?: Node | null }[];
			};
			if (entrada.startTime < inicio) continue;
			window.gravacaoVisual?.deslocamentos.push({
				valor: value,
				elemento: descrever(sources[0]?.node),
			});
		}
	}).observe({ type: "layout-shift", buffered: true });
}

/** Records how pages look while they load. */
export interface GravadorVisual {
	/**
	 * Opens a page and records it until it goes quiet.
	 *
	 * @param caminho - Path the page ends at.
	 * @param abrir - Action that opens it.
	 *
	 * @returns The recording.
	 */
	gravar: (caminho: string, abrir: () => Promise<unknown>) => Promise<GravacaoVisual>;
}

/**
 * Prepares a page to be recorded: slows the application's responses by the same amount every time
 * and installs the recorder. Call it after signing in.
 *
 * @param page - Test page.
 *
 * @returns The recorder.
 */
export async function gravadorVisual(page: Page): Promise<GravadorVisual> {
	const abertas = new Set<Request>();
	let ultimaMudanca = Date.now();
	const mudou = (pedido: Request, aberta: boolean) => {
		if (aberta) abertas.add(pedido);
		else abertas.delete(pedido);
		ultimaMudanca = Date.now();
	};
	page.on("request", (pedido) => {
		mudou(pedido, true);
	});
	page.on("requestfinished", (pedido) => {
		mudou(pedido, false);
	});
	page.on("requestfailed", (pedido) => {
		mudou(pedido, false);
	});
	await page.addInitScript(gravarNaPagina);
	await page.route(
		(url) =>
			["localhost", "127.0.0.1"].includes(url.hostname) && !url.pathname.startsWith("/_next/"),
		async (rota) => {
			await new Promise((resolve) => {
				setTimeout(resolve, ATRASO_MS);
			});
			await rota.continue();
		},
	);
	return {
		async gravar(caminho, abrir) {
			await abrir();
			// A redirect (no permission, record not found) fails here instead of using up the test.
			await expect(page).toHaveURL((url) => url.pathname === caminho, { timeout: PRAZO_MS });
			while (abertas.size > 0 || Date.now() - ultimaMudanca < CALMA_MS)
				await page.waitForTimeout(50);
			const gravacao = await page.evaluate(() => window.gravacaoVisual);
			if (!gravacao?.quadros.length) throw new Error(`Nada foi gravado em ${caminho}.`);
			return gravacao;
		},
	};
}
