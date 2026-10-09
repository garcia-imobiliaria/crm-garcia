// explorar-fotos-imovel.js
// Testa se o parâmetro "dependencies_on_edit=true" faz a API devolver
// a galeria completa de fotos (que normalmente não vem).

import "dotenv/config";

const CHAVE = process.env.IMOBZI_SECRET_KEY;

// Um imóvel real que já vimos ter dono (pode trocar por qualquer
// imobzi_id que você veja na sua tabela `imoveis`)
const PROPERTY_ID = "4710918606290944";

async function buscar(comDependencias: boolean): Promise<Record<string, unknown> | null> {
	const caminho = comDependencias
		? `/property/${PROPERTY_ID}?dependencies_on_edit=true`
		: `/property/${PROPERTY_ID}`;

	const resposta = await fetch(`https://api.imobzi.app/v1${caminho}`, {
		headers: { "X-Imobzi-Secret": CHAVE ?? "" },
	});

	if (!resposta.ok) {
		console.error(`❌ Erro ${resposta.status}:`, await resposta.text());
		return null;
	}
	return (await resposta.json()) as Record<string, unknown>;
}

async function explorar() {
	if (!CHAVE) {
		console.error("❌ IMOBZI_SECRET_KEY não encontrada no .env");
		return;
	}

	const dados = await buscar(false);
	if (!dados) return;

	const camposDeInteresse = [
		"photos",
		"owners",
		"multimidias",
		"links",
		"iptu_installments",
		"site_title",
		"floors",
		"elevators",
		"property_block",
		"features",
	];

	camposDeInteresse.forEach((campo) => {
		console.log(`\n--- "${campo}" ---`);
		console.log(JSON.stringify(dados[campo], null, 2));
	});
}

void explorar();
