const {test}=require('node:test');const assert=require('node:assert/strict');
const {concordancia,assinaturas}=require('../src/services/participantesContrato');
const mulher={nome:'Pessoa A',tratamento:'feminino'},homem={nome:'Pessoa B',tratamento:'masculino'};
test('concordância de grupos e papéis sem inferência pelo nome',()=>{
 assert.equal(concordancia('locador',[mulher]).termo,'locadora');assert.equal(concordancia('locador',[homem]).termo,'locador');
 assert.equal(concordancia('vendedor',[mulher,mulher]).termo,'vendedoras');assert.equal(concordancia('vendedor',[mulher,homem]).termo,'vendedores');
 assert.equal(concordancia('fiador',[homem,homem]).termo,'fiadores');assert.equal(concordancia('locatario',[homem,homem]).termo,'locatários');
 assert.equal(concordancia('comprador',[mulher,mulher]).a,'às');assert.equal(concordancia('vendedor',[homem,homem]).promete,'prometem');
 assert.throws(()=>concordancia('locador',[{nome:'Maria'}]));
});
test('assinaturas preservam casais e omitem cônjuge inexistente',()=>{
 const linhas=assinaturas('vendedor',[{...mulher,conjuge:homem},homem,{...homem,conjuge:mulher}]);
 assert.deepEqual(linhas.map(l=>l.length),[2,1,2]);assert.equal(linhas[0][1].nome,homem.nome);
 assert.equal(linhas[0][1].papel,'Cônjuge');assert.throws(()=>assinaturas('vendedor',[{...homem,tipo_pessoa:'juridica',conjuge:mulher}]));
});
