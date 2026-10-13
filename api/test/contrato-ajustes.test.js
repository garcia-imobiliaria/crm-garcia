const test=require('node:test'),assert=require('node:assert/strict');
const {fixture}=require('./modelos-originais.test');
const {validar,qualificar}=require('../src/services/contratoBase');
const {gerar}=require('../src/services/contratoModeloOriginal');

test('contato e cônjuge preservam telefone, email e RG opcional no contrato',()=>{
 const d=fixture('fiador');Object.assign(d.locatarios[0],{telefone:'(83) 99999-0000',email:'locatario@example.com'});
 d.locatarios[0].conjuge={...d.locatarios[0],nome:'Pessoa D',cpf:'99422233344',telefone:'(83) 98888-0000',email:'conjuge@example.com',rg:'1234',orgao_expedidor:'SSP/PB'};
 const normalizado=validar(d),texto=gerar(normalizado).substituicoes[9];
 assert.equal(normalizado.locatarios[0].email,'locatario@example.com');
 assert.ok(texto.includes('(83) 99999-0000'));assert.ok(texto.includes('locatario@example.com'));assert.ok(!texto.includes('conjuge@example.com'));assert.ok(!texto.includes('(83) 98888-0000'));
 assert.ok(texto.includes('RG nº 1234 SSP/PB'));assert.ok(!texto.includes('Rua de Teste'));
 assert.ok(!qualificar(normalizado.locatarios[0].conjuge).includes('undefined'));
});
test('fiador usa endereço e elimina os dois parágrafos removidos',()=>{
 const c=gerar(fixture('fiador')),texto=Object.values(c.substituicoes).join('\n');
 assert.ok(c.substituicoes[10].includes('Rua de Teste'));
 assert.equal(c.substituicoes[27],'');assert.equal(c.substituicoes[29],'');
 assert.match(texto,/Os FIADORES renunciam/);assert.match(texto,/Os FIADORES não se eximirão/);
 assert.ok(!texto.includes('Tag do portão'));assert.ok(!texto.includes('remanejamento do painel'));
});
test('inclusões são descritas conforme as opções em fiador e seguro',()=>{
 for(const tipo of ['fiador','seguro'])for(const agua of [false,true])for(const gas of [false,true]){
  const d={...fixture(tipo),condominio_incluso:true,agua_inclusa:agua,gas_incluso:gas};
  const texto=Object.values(gerar(d).substituicoes).find(t=>t.startsWith('Como aluguel mensal'));
  assert.ok(texto.includes('já incluso o condomínio'));
  if(agua&&gas)assert.ok(texto.includes('(estando a água e o gás inclusos no valor do condomínio)'));
  else{assert.ok(texto.includes('Água '+(agua?'inclusa':'não inclusa')));assert.ok(texto.includes('gás '+(gas?'incluso':'não incluso')));}
 }
});
