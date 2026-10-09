// explorar-contato-detalhe.js
// Busca o DETALHE de um único contato (não a lista) para confirmarmos
// se é aí que aparece o vínculo com os imóveis, e qual o formato real
// do telefone nesse nível.

import "dotenv/config";

const CHAVE = process.env.IMOBZI_SECRET_KEY;

// Troque este valor pelo código do proprietário (o número que aparece
// na URL do Imobzi, ex: .../person-292 → o código é 292)
const PERSON_CODE = "292";

async function explorar() {
	if (!CHAVE) {
		console.error("❌ IMOBZI_SECRET_KEY não encontrada no .env");
		return;
	}

	console.log(`Buscando detalhe do contato de código ${PERSON_CODE}...\n`);

	const resposta = await fetch(`https://api.imobzi.app/v1/person/code/${PERSON_CODE}`, {
		headers: { "X-Imobzi-Secret": CHAVE },
	});

	if (!resposta.ok) {
		console.error(`❌ Erro ${resposta.status}:`, await resposta.text());
		return;
	}

	const dados = (await resposta.json()) as Record<string, unknown>;

	console.log("Chaves do nível mais alto:", Object.keys(dados));
	console.log("\n--- Detalhe completo ---\n");
	console.log(JSON.stringify(dados, null, 2));
}

void explorar();
