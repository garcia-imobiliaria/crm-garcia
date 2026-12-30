import { describe, expect, test } from "vitest";

import { ehRobo } from "../lib/robos";

describe("ehRobo", () => {
	test.each([
		["Google", "Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)"],
		[
			"Google no celular",
			"Mozilla/5.0 (Linux; Android 6.0.1; Nexus 5X Build/MMB29P) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Mobile Safari/537.36 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)",
		],
		["Bing", "Mozilla/5.0 (compatible; bingbot/2.0; +http://www.bing.com/bingbot.htm)"],
		["prévia do Facebook", "facebookexternalhit/1.1"],
		["prévia do WhatsApp", "WhatsApp/2.23.20.0"],
		[
			"navegador automático",
			"Mozilla/5.0 (X11; Linux x86_64) HeadlessChrome/140.0.0.0 Safari/537.36",
		],
		["linha de comando", "curl/8.5.0"],
		["sem identificação", ""],
		["cabeçalho ausente", null],
	])("%s não conta", (_nome, agente) => {
		expect(ehRobo(agente)).toBe(true);
	});

	test.each([
		[
			"Chrome no Android",
			"Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Mobile Safari/537.36",
		],
		[
			"Safari no iPhone",
			"Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1",
		],
		[
			"celular da marca Cubot",
			"Mozilla/5.0 (Linux; Android 13; CUBOT KINGKONG 9) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Mobile Safari/537.36",
		],
		[
			"navegador do Instagram",
			"Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Instagram 350.0.0.0",
		],
	])("%s conta", (_nome, agente) => {
		expect(ehRobo(agente)).toBe(false);
	});
});
