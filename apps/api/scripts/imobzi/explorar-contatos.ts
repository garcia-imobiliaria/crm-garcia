// explorar-contatos.js
// Mesma ideia do explorar-imobzi.js: olhar o formato real de um contato
// antes de escrever a importação de verdade — principalmente pra
// confirmar como vem o vínculo entre contato e imóvel (proprietário).

const CHAVE = process.env.IMOBZI_SECRET_KEY;

interface Contato {
	properties?: unknown[];
}
interface RespostaContatos {
	count?: number;
	contacts?: Contato[];
}

async function explorar() {
	if (!CHAVE) {
		console.error("❌ IMOBZI_SECRET_KEY não encontrada no .env");
		return;
	}

	console.log("Buscando contatos no Imobzi...\n");

	const resposta = await fetch("https://api.imobzi.app/v1/contacts?contact_type=all", {
		headers: { "X-Imobzi-Secret": CHAVE },
	});

	if (!resposta.ok) {
		console.error(`❌ Erro ${resposta.status}:`, await resposta.text());
		return;
	}

	const dados = (await resposta.json()) as RespostaContatos;

	console.log("Chaves do nível mais alto:", Object.keys(dados));
	console.log("Total de contatos (count):", dados.count);

	// Mostra só o PRIMEIRO contato que tiver ao menos 1 imóvel vinculado,
	// pra já vermos o formato do vínculo direto.
	const comImovel = (dados.contacts ?? []).find(
		(contato) => contato.properties && contato.properties.length > 0,
	);

	if (comImovel) {
		console.log("\n--- Exemplo de contato COM imóvel vinculado ---\n");
		console.log(JSON.stringify(comImovel, null, 2));
	} else {
		console.log('\n⚠ Nenhum contato desta página tem "properties" preenchido.');
		console.log("Mostrando o primeiro contato da lista, de qualquer forma:\n");
		console.log(JSON.stringify(dados.contacts?.[0], null, 2));
	}
}

void explorar();

export {};
