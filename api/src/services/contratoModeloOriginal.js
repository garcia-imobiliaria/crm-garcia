const {concordancia,assinaturas}=require('./participantesContrato');
const br=v=>v.split('-').reverse().join('/');
const moeda=v=>Number(v||0).toLocaleString('pt-BR',{style:'currency',currency:'BRL'});
function gerar(d){const base=require('../modelos/'+(d.garantia==='seguro'?'loft':'fiador')+'.json'),qualificar=require('./contratoBase').qualificar;const grupos={locador:d.locadores,locatario:d.locatarios,fiador:d.fiadores};
 const pessoas=(grupo)=>grupos[grupo].map(p=>qualificar(p)).join('; ');
 function tratamento(texto){for(const [papel,lista] of Object.entries(grupos)){if(!lista.length)continue;const c=concordancia(papel,lista),raiz=papel==='locatario'?'LOCAT[ÁA]RI[OA]S?':papel==='fiador'?'FIADOR(?:A|ES|AS)?':'LOCADOR(?:A|ES|AS)?';texto=texto.replace(new RegExp('(^|\\s)(pelos|pelas|pelo|pela|dos|das|do|da|aos|às|ao|à|os|as|o|a) ('+raiz+')\\b','gi'),(_,esp,art)=>{const low=art.toLowerCase();const novo=/^pel/.test(low)?'pel'+c.artigo:/^d/.test(low)?c.de:/^(aos|às|ao|à)$/.test(low)?c.a:c.artigo;return esp+(art[0]===art[0].toUpperCase()?novo[0].toUpperCase()+novo.slice(1):novo)+' '+c.termo.toUpperCase();});texto=texto.replace(new RegExp('\\b'+raiz+'\\b','gi'),c.termo.toUpperCase());}
 if(d.fiadores.length===1){texto=texto.replace('Concordam com os termos','Concorda com os termos').replace('já qualificados acima','já qualificad'+(d.fiadores[0].tratamento==='feminino'?'a':'o')+' acima').replace('que se configuram também como principais pagadores','que se configura também como principal pagador'+(d.fiadores[0].tratamento==='feminino'?'a':'')).replace('renunciam expressamente','renuncia expressamente').replace('não se eximirão','não se eximirá');}
 return texto;}
 const linhas=[];let pulaGarantia=false;
 for(const {texto:orig} of base){let t=orig;
 if(t.startsWith('CONTRATO DE'))continue;
 if(/^I\s*[–-]\s*LOCADOR/.test(t))t='I – '+concordancia('locador',d.locadores).termo.toUpperCase()+': '+pessoas('locador')+'.';
 if(/^III\s*[–-]/.test(t))t='III – '+concordancia('locatario',d.locatarios).termo.toUpperCase()+': '+pessoas('locatario')+'.';
 if(/^IV\s*[–-]\s*FIADOR/.test(t)){if(d.garantia!=='fiador')continue;t='IV – '+concordancia('fiador',d.fiadores).termo.toUpperCase()+': '+pessoas('fiador')+'.';}
 if(t.startsWith('Endereço do Imóvel:'))t='Endereço do Imóvel: '+d.endereco_imovel+(d.descricao_imovel?'. '+d.descricao_imovel:'');
 if(t.startsWith('Como aluguel mensal'))t='Como aluguel mensal, a LOCATÁRIA se obrigará a pagar o valor de '+moeda(d.aluguel)+', '+(d.condominio_incluso?'já incluso o condomínio':'não incluso o condomínio, no valor de '+moeda(d.condominio))+'. Água '+(d.agua_inclusa?'inclusa':'não inclusa')+' e gás '+(d.gas_incluso?'incluso':'não incluso')+'. Caso o condomínio sofra algum reajuste, o valor será repassado a LOCATÁRIA. Primeiro vencimento: '+br(d.vencimento)+'. Forma de pagamento: '+({pix:'Pix',dinheiro:'dinheiro',boleto:'boleto',cheque:'cheque',transferencia:'transferência'}[d.pagamento]||d.pagamento)+'.';
 t=t.replace('(IGPM ou IGP ou IPC, etc.)',d.indice_reajuste);
 if(d.padroes?.multa_atraso)t=t.replace('2% (dois)',d.padroes.multa_atraso+'%');
 if(d.padroes?.juros_mensal)t=t.replace('1% (um por cento)',d.padroes.juros_mensal+'%');
 if(d.padroes?.multa_rescisao)t=t.replace('03 (três) aluguéis',d.padroes.multa_rescisao+' aluguéis');
 if(t.startsWith('A presente locação terá o lapso temporal'))t='A presente locação terá o lapso temporal de validade de '+br(d.inicio)+' a '+br(d.fim)+', data a qual o imóvel deverá ser devolvido nas condições previstas no contrato, efetivando-se com a entrega das chaves, independentemente de aviso ou qualquer outra medida judicial ou extrajudicial.';
 if(/CLÁUSULA DÉCIMA SETIMA/.test(t)){pulaGarantia=true;linhas.push(d.garantia==='caucao'?'CLÁUSULA DÉCIMA SÉTIMA: DA CAUÇÃO':t,tratamento(d.clausula_garantia.replaceAll('{garantia_valor}',moeda(d.garantia_valor)).replaceAll('{garantia_descricao}',d.garantia_descricao||'').replaceAll('{fiadores}',pessoas('fiador'))));continue;}
 if(pulaGarantia){if(/CLÁUSULA DÉCIMA OITAVA/.test(t))pulaGarantia=false;else continue;}
 linhas.push(tratamento(t));
 }
 if(d.encargos)linhas.push('ENCARGOS INFORMADOS',d.encargos);if(d.clausulas)linhas.push('CONDIÇÕES ADICIONAIS',d.clausulas);
 const secoes=[];for(const t of linhas){if(/^CLÁUSULA|^ENCARGOS INFORMADOS|^CONDIÇÕES ADICIONAIS/.test(t))secoes.push({titulo:t,texto:''});else{if(!secoes.length)secoes.push({titulo:'',texto:''});const s=secoes.at(-1);s.texto+=(s.texto?'\n\n':'')+t;}}
 const pares=[...assinaturas('locador',d.locadores),...assinaturas('locatario',d.locatarios),...(d.fiadores.length?assinaturas('fiador',d.fiadores):[])];for(const p of d.testemunhas)if(p.nome)pares.push([{nome:p.nome,papel:'Testemunha'+(p.cpf?' · CPF '+p.cpf:'')}]);return {original:true,titulo:d.garantia==='seguro'?base[0].texto:d.garantia==='caucao'?'CONTRATO DE LOCAÇÃO RESIDENCIAL, COM CAUÇÃO':base[0].texto,subtitulo:'',secoes,local:d.cidade_assinatura+', '+br(d.assinatura),pares};
}
module.exports={gerar};
