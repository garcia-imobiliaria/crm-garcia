const test=require('node:test'),assert=require('node:assert/strict');
const {qualificar}=require('../src/services/qualificacaoContrato');
const {fixture}=require('./modelos-originais.test');
const {gerar}=require('../src/services/contratoModeloOriginal');
test('qualificação usa documento formatado e dados únicos com preferência pelo titular',()=>{
 const p={nome:'Pessoa Principal',tratamento:'masculino',cpf:'12345678901',rg:'123456',orgao_expedidor:'SSP/PB',nacionalidade:'Brasileiro',profissao:'Engenheiro',endereco:'Rua Principal',telefone:'(83) 99999-0001 / (83) 99999-0002',email:'principal@example.com;outro@example.com'};
 p.conjuge={nome:'Pessoa Cônjuge',tratamento:'feminino',cpf:'23456789012',endereco:'Rua Cônjuge',telefone:'(83) 99999-0003',email:'conjuge@example.com'};
 const texto=qualificar(p);assert.match(texto,/brasileiro, engenheiro/);assert.match(texto,/RG nº 123456 SSP\/PB e CPF nº 123\.456\.789-01/);
 for(const removido of ['Rua Cônjuge','99999-0002','99999-0003','outro@example.com','conjuge@example.com'])assert.ok(!texto.includes(removido));
 const fallback=qualificar({...p,endereco:'',telefone:'',email:''});for(const esperado of ['Rua Cônjuge','99999-0003','conjuge@example.com'])assert.ok(fallback.includes(esperado));
});
test('locação omite contato e assinatura do locador; pagamento usa o dia configurado',()=>{
 for(const tipo of ['fiador','seguro']){
  const d=fixture(tipo);Object.assign(d.locadores[0],{telefone:'TELEFONE DO LOCADOR',email:'locador@example.com'});d.pagamento='boleto';d.vencimento='2026-06-05';
  const c=gerar(d);assert.ok(!c.substituicoes[4].includes('TELEFONE'));assert.ok(!c.substituicoes[4].includes('@'));
  assert.ok(c.pares.flat().every(p=>!/^locador/i.test(p.papel)));
  assert.match(Object.values(c.substituicoes).find(t=>t.startsWith('Como aluguel')),/no dia 5 de todo mês mediante boleto bancário/);
  assert.ok(!Object.values(c.substituicoes).join(' ').includes('Primeiro vencimento:'));
 }
});
test('download usa título seguro, incluindo acentos e sem extensão duplicada',()=>{
 const nome=require('../src/services/nomeArquivoContrato');assert.equal(nome('Locação – Aluguel 1','pdf'),'Locação – Aluguel 1.pdf');
 assert.equal(nome('Contrato.docx','docx'),'Contrato.docx');assert.equal(nome('../A\r\nB: contrato','pdf'),'.. A B contrato.pdf');assert.equal(nome('','pdf'),'Contrato.pdf');
});
