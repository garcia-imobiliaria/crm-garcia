const UUID=/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const tipos=['irmao','irma','pai','mae','filho','filha','avo','avo_feminina','neto','neta','conjuge','namoro','empresa','socio','outro'];
function validar(b){
 const d={};for(const k of ['orgao_expedidor','nacionalidade','estado_civil','profissao','endereco_completo'])if(b[k]!==undefined){if(b[k]!==null&&(typeof b[k]!=='string'||b[k].length>(k==='endereco_completo'?700:200)))throw Error('Campo inválido: '+k);d[k]=b[k]?.trim()||null;}
 if(b.sexo!==undefined){if(b.sexo!==null&&!['masculino','feminino','outro','nao_informado'].includes(b.sexo))throw Error('Sexo inválido.');d.sexo=b.sexo;}
 for(const [k,campos] of Object.entries({endereco:['pais','cep','logradouro','numero','complemento','bairro','cidade','estado'],dados_bancarios:['banco','agencia','conta','tipo','titular','documento','pix_tipo','pix']}))if(b[k]!==undefined){if(!b[k]||typeof b[k]!=='object'||Array.isArray(b[k]))throw Error('Dados inválidos: '+k);d[k]={};for(const c of campos)if(b[k][c]!=null){if(typeof b[k][c]!=='string'||b[k][c].length>180)throw Error('Campo inválido: '+c);d[k][c]=b[k][c].trim();}d[k]=JSON.stringify(d[k]);}
 if(b.telefones!==undefined){if(!Array.isArray(b.telefones)||b.telefones.length>10)throw Error('Informe até 10 telefones.');const nums=b.telefones.map(t=>{if(!t||typeof t.numero!=='string'||!/^\+?[0-9() .-]{8,25}$/.test(t.numero))throw Error('Telefone inválido.');let n=t.numero.replace(/\D/g,'');if(!t.numero.startsWith('+'))n='55'+n;if(n.startsWith('55')&&![12,13].includes(n.length)||n.length<8||n.length>15)throw Error('Revise o DDI, DDD e número do telefone.');if(t.ddi!==undefined&&(!/^[1-9][0-9]{0,2}$/.test(t.ddi)||!n.startsWith(t.ddi)))throw Error('Código do país inválido.');return {numero:'+'+n,...(t.ddi?{ddi:t.ddi}:{})};});if(new Set(nums.map(t=>t.numero)).size!==nums.length)throw Error('Telefone repetido neste contato.');d.telefones=JSON.stringify(nums);d.telefone=nums[0]?.numero||null;}
 for(const k of ['privado'])if(b[k]!==undefined){if(typeof b[k]!=='boolean')throw Error('Privacidade inválida.');d[k]=b[k];}
 for(const k of ['acesso_usuarios','bloqueados'])if(b[k]!==undefined){if(!Array.isArray(b[k])||b[k].length>100||b[k].some(id=>!UUID.test(id)))throw Error('Seleção de usuários inválida.');d[k]=[...new Set(b[k])];}
 return d;
}
module.exports={validar,tipos,UUID};
