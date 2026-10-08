// explorar-imobzi.js
// Objetivo: buscar os imóveis reais do Imobzi e mostrar exatamente
// o formato que a resposta vem, ANTES de escrevermos a lógica de
// importação de verdade. Isso evita "adivinhar" a estrutura.

require('dotenv').config();

async function explorar() {
  const chave = process.env.IMOBZI_SECRET_KEY;

  if (!chave) {
    console.error('❌ Não encontrei a IMOBZI_SECRET_KEY no arquivo .env. Confira o Passo 1.');
    return;
  }

  console.log('Buscando imóveis no Imobzi...\n');

  const resposta = await fetch('https://api.imobzi.app/v1/properties', {
    method: 'GET',
    headers: {
      'X-Imobzi-Secret': chave,
    },
  });

  if (!resposta.ok) {
    console.error(`❌ A API respondeu com erro ${resposta.status}:`);
    console.error(await resposta.text());
    return;
  }

  const dados = await resposta.json();

  // Mostra a "forma" da resposta: é uma lista direta? tem um envelope
  // com "properties" e "cursor"? Isso é o que vamos confirmar juntos.
  console.log('Chaves do nível mais alto da resposta:', Object.keys(dados));
  console.log('\n--- Resposta completa (JSON) ---\n');
  console.log(JSON.stringify(dados, null, 2));
}

explorar();
