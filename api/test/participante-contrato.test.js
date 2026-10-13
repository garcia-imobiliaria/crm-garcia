const test=require('node:test'),assert=require('node:assert/strict');
test('telefones, estado civil e nacionalidade dos participantes',async()=>{
 const f=await import('../../web/lib/participante-contrato.js');
 assert.equal(f.mascaraTelefone('+5583995000001'),'(83) 99500-0001');
 assert.equal(f.mascaraTelefone('8332261188'),'(83) 3226-1188');
 assert.equal(f.mascaraTelefone('8399500'),'(83) 9950-0');
 assert.equal(f.mascaraTelefone('+351912345678'),'+351912345678');
 for(const [v,esperado] of [['Viúva','viuvo'],['Solteira','solteiro'],['CASADO','casado'],['União estável','uniao_estavel']])assert.equal(f.estadoCivilValor(v),esperado);
 assert.equal(f.ajustarNacionalidade('','masculino'),'Brasileiro');
 assert.equal(f.ajustarNacionalidade('Brasileiro','feminino'),'Brasileira');
 assert.equal(f.ajustarNacionalidade('Portuguesa','feminino'),'Portuguesa');
 assert.equal(f.prepararPessoa({tratamento:'feminino',telefone:'+5583995000001'}).telefone,'(83) 99500-0001');
});
