const test=require('node:test'),assert=require('node:assert/strict'),e=require('../src/services/extensoContrato');
test('dinheiro por extenso: singular, centavos, centenas, milhares, milhões e bilhões',()=>{
 for(const [v,t] of [['0','zero reais'],['0.01','um centavo'],['0.10','dez centavos'],['1','um real'],['1.01','um real e um centavo'],['100','cem reais'],['101.20','cento e um reais e vinte centavos'],['1000','mil reais'],['1001','mil e um reais'],['1250.59','mil duzentos e cinquenta reais e cinquenta e nove centavos'],['1000000','um milhão de reais'],['2000000.50','dois milhões de reais e cinquenta centavos'],['1000000000','um bilhão de reais'],['9999999999.99','nove bilhões novecentos e noventa e nove milhões novecentos e noventa e nove mil novecentos e noventa e nove reais e noventa e nove centavos']])assert.equal(e.monetario(v),t,v);
 assert.equal(e.dinheiro('1234.56'),'R$ 1.234,56 (mil duzentos e trinta e quatro reais e cinquenta e seis centavos)');assert.equal(e.decimal(e.centavos('0.30')-e.centavos('0.20')),'0.10');for(const v of ['1.999','-1','1,50','NaN'])assert.throws(()=>e.dinheiro(v));
});
test('datas por extenso e prazos usam calendário, ano bissexto e dias residuais',()=>{
 assert.equal(e.data('2025-05-22'),'22/05/2025 (vinte e dois de maio de dois mil e vinte e cinco)');assert.match(e.data('2024-02-01'),/primeiro de fevereiro/);
 for(const [a,b,m,d] of [['2025-05-22','2026-05-22',12,0],['2024-02-29','2025-02-28',12,0],['2024-02-29','2025-03-01',12,1],['2025-01-31','2025-02-28',1,0],['2024-01-31','2024-02-29',1,0],['2025-01-31','2025-03-30',1,30],['2024-02-28','2024-03-01',0,2],['2025-02-28','2025-03-01',0,1]]){const p=e.prazo(a,b);assert.equal(p.meses,m,a+' '+b);assert.equal(p.dias,d);}
 assert.equal(e.prazo('2025-01-01','2025-02-02').texto,'1 (um) mês e 1 (um) dia');assert.throws(()=>e.data('2025-02-29'));assert.throws(()=>e.data('2025-04-31'));assert.throws(()=>e.prazo('2025-01-02','2025-01-01'));
});
test('modelos usam valores e datas reais em vez de exemplos fixos',()=>{
 const {fixture}=require('./modelos-originais.test');for(const garantia of ['fiador','seguro']){const d=fixture(garantia);Object.assign(d,{aluguel:'1280.35',inicio:'2024-02-29',fim:'2025-03-01'});const s=Object.values(require('../src/services/contratoModeloOriginal').gerar(d).substituicoes).join(' ');assert.ok(s.includes(e.dinheiro(d.aluguel)));assert.ok(s.includes('12 (doze) meses e 1 (um) dia'));assert.ok(s.includes(e.data(d.inicio)));assert.ok(s.includes(e.data(d.fim)));}
 const d=require('./contrato-venda.test').fixture();d.venda.prazo_posse='1';const c=require('../src/services/contratoVenda').gerar(d);assert.ok(c.substituicoes[15].includes(e.dinheiro(d.aluguel)));assert.match(c.substituicoes[47],/1 \(um\) dia a contar/);assert.match(c.substituicoes[19],/setenta e cinco mil reais/);assert.ok(c.local.includes(e.data(d.assinatura||d.inicio)));
});
test('modelos base têm campos descritivos e não usam cadastros ou dados de exemplo',()=>{
 const {preparar}=require('../src/services/contratoModeloBase');for(const [m,g] of [['locacao','fiador'],['locacao','seguro'],['locacao','caucao'],['venda','']]){const p=preparar(m,g),t=JSON.stringify(p.conteudo);assert.ok(p.conteudo.modeloBase);assert.match(t,/\[NOME COMPLETO/);assert.match(t,/POR EXTENSO/);assert.ok(!/\bxxx?\b|Pessoa A|Rua de Teste|99122233344/.test(t));for(const campo of Object.values(p.conteudo.substituicoes).join(' ').match(/\[[^\]]+\]/g)||[]){assert.equal(campo,campo.toLocaleUpperCase('pt-BR'));}}
 assert.throws(()=>preparar('temporada','fiador'));assert.throws(()=>preparar('locacao','desconhecida'));
});

test('modelo base LOFT preserva os itens romanos da garantia, sem repetir a qualificação',()=>{const s=require('../src/services/contratoModeloBase').preparar('locacao','seguro').conteudo.substituicoes;for(const p of require('../src/modelos/loft.json').filter(p=>p.indice>98&&p.indice<130))assert.equal(s[p.indice],p.texto);});
