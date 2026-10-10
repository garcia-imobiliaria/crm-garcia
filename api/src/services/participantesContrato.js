// Regras compartilhadas pelo futuro editor e pelos modelos de documentos.
// Nunca infere tratamento pelo nome nem atribui papel contratual ao cônjuge.
const papeis={locador:['locador','locadora'],locatario:['locatário','locatária'],vendedor:['vendedor','vendedora'],comprador:['comprador','compradora'],fiador:['fiador','fiadora']};
function validarPessoa(p){if(!p||typeof p.nome!=='string'||!p.nome.trim()||p.nome.length>160||!['masculino','feminino'].includes(p.tratamento))throw Error('Informe nome e tratamento gramatical de cada participante.');}
function concordancia(papel,participantes){
 if(!papeis[papel]||!Array.isArray(participantes)||!participantes.length)throw Error('Informe papel e participantes.');
 participantes.forEach(validarPessoa);
 const f=participantes.every(p=>p.tratamento==='feminino'),plural=participantes.length>1,s=plural?'s':'';
 const termo=papeis[papel][f?1:0]+(plural?(papel.endsWith('dor')&&!f?'es':'s'):'');
 return {termo,artigo:(f?'a':'o')+s,de:(f?'da':'do')+s,a:f?(plural?'às':'à'):(plural?'aos':'ao'),pronome:(f?'ela':'ele')+s,inscrito:(f?'inscrita':'inscrito')+s,obrigado:(f?'obrigada':'obrigado')+s,representado:(f?'representada':'representado')+s,declara:plural?'declaram':'declara',promete:plural?'prometem':'promete'};
}
function assinaturas(papel,participantes){
 concordancia(papel,participantes);
 return participantes.map(p=>{
  const titular={nome:p.nome.trim(),papel:concordancia(papel,[p]).termo};
  if(!p.conjuge)return [titular];
  validarPessoa(p.conjuge);
  if(p.tipo_pessoa==='juridica')throw Error('O cônjuge do representante não é incluído automaticamente na assinatura da pessoa jurídica.');
  return [titular,{nome:p.conjuge.nome.trim(),papel:'Cônjuge',tratamento:p.conjuge.tratamento}];
 });
}
module.exports={concordancia,assinaturas};
