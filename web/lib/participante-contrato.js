export const estadosCivis=[['solteiro','Solteiro(a)'],['casado','Casado(a)'],['divorciado','Divorciado(a)'],['separado','Separado(a)'],['viuvo','Viúvo(a)'],['uniao_estavel','União estável']];
export function estadoCivilValor(v=''){
 const s=v.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').trim();
 return estadosCivis.find(([k])=>k==='uniao_estavel'?/uniao/.test(s):s.startsWith(k.slice(0,-1)))?.[0]||'';
}
export function nacionalidadePadrao(tratamento){return tratamento==='feminino'?'Brasileira':tratamento==='masculino'?'Brasileiro':'';}
export function ajustarNacionalidade(valor,tratamento){return !valor||/^brasileir[oa]$/i.test(valor.trim())?nacionalidadePadrao(tratamento):valor;}
export function mascaraTelefone(v=''){
 let n=v.replace(/\D/g,'');const internacional=v.startsWith('+')&&!v.startsWith('+55');
 if(internacional)return '+'+n.slice(0,15);
 if(n.startsWith('55')&&n.length>11)n=n.slice(2);
 n=n.slice(0,11);if(n.length<=2)return n;
 const corpo=n.slice(2),corte=corpo.length>8?5:4;
 return '('+n.slice(0,2)+') '+corpo.slice(0,corte)+(corpo.length>corte?'-'+corpo.slice(corte):'');
}
export function prepararPessoa(p){return {...p,nacionalidade:ajustarNacionalidade(p.nacionalidade,p.tratamento),estado_civil:estadoCivilValor(p.estado_civil),telefone:mascaraTelefone(p.telefone||p.telefones?.[0]?.numero||''),...(p.conjuge?{conjuge:prepararPessoa(p.conjuge)}:{})};}
