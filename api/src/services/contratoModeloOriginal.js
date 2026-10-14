const {concordancia,assinaturas}=require('./participantesContrato');
const extenso=require('./extensoContrato');
const br=extenso.data;
const moeda=v=>extenso.dinheiro(v||'0');
function gerar(d){const base=require('../modelos/'+(d.garantia==='seguro'?'loft':'fiador')+'.json'),qualificar=require('./contratoBase').qualificar;const grupos={locador:d.locadores,locatario:d.locatarios,fiador:d.fiadores};
 const pessoas=(grupo)=>grupos[grupo].map(p=>{const limpar=q=>({...q,...(grupo!=='fiador'?{endereco:''}:{}),...(grupo==='locador'?{telefone:'',email:''}:{})});return qualificar({...limpar(p),conjuge:p.conjuge?limpar(p.conjuge):null});}).join('; ');
 function tratamento(texto){if(/^(?:I|III|IV)\s*[–-]/.test(texto))return texto;for(const [papel,lista] of Object.entries(grupos)){if(!lista.length)continue;const c=concordancia(papel,lista),raiz=papel==='locatario'?'LOCAT[ÁA]RI[OA]S?':papel==='fiador'?'FIADOR(?:A|ES|AS)?':'LOCADOR(?:A|ES|AS)?';texto=texto.replace(new RegExp('(^|\\s)(pelos|pelas|pelo|pela|dos|das|do|da|aos|às|ao|à|os|as|o|a) ('+raiz+')\\b','gi'),(_,esp,art)=>{const low=art.toLowerCase();const novo=/^pel/.test(low)?'pel'+c.artigo:/^d/.test(low)?c.de:/^(aos|às|ao|à)$/.test(low)?c.a:c.artigo;return esp+(art[0]===art[0].toUpperCase()?novo[0].toUpperCase()+novo.slice(1):novo)+' '+c.termo.toUpperCase();});texto=texto.replace(new RegExp('\\b'+raiz+'\\b','gi'),c.termo.toUpperCase());}
 if(d.fiadores.length===1){texto=texto.replace('Concordam com os termos','Concorda com os termos').replace('já qualificados acima','já qualificad'+(d.fiadores[0].tratamento==='feminino'?'a':'o')+' acima').replace('que se configuram também como principais pagadores','que se configura também como principal pagador'+(d.fiadores[0].tratamento==='feminino'?'a':''));}
 return texto.replace(/(?:O|A|Os|As) FIADOR(?:A|ES|AS)? renuncia(?:m)?/g,'Os FIADORES renunciam').replace(/(?:O|A|Os|As) FIADOR(?:A|ES|AS)? não se eximir(?:á|ão)/g,'Os FIADORES não se eximirão');}
 const linhas=[],substituicoes={};let pulaGarantia=false;const inicioGarantia=d.garantia==='seguro'?98:102,fimGarantia=d.garantia==='seguro'?130:108;const paragrafosGarantia=base.filter(p=>p.indice>inicioGarantia&&p.indice<fimGarantia);const textosGarantia=d.clausula_garantia.replaceAll('{garantia_valor}',moeda(d.garantia_valor)).replaceAll('{garantia_descricao}',d.garantia_descricao||'').replaceAll('{fiadores}',pessoas('fiador')).split(/\n\s*\n/);paragrafosGarantia.forEach((p,i)=>{substituicoes[p.indice]=tratamento(i===paragrafosGarantia.length-1?textosGarantia.slice(i).join('\n'):textosGarantia[i]||'');});
 for(const {indice,texto:orig} of base){let t=orig;
 if(t.startsWith('CONTRATO DE'))continue;
 if(/declara receber uma Tag do portão|Parágrafo Único: Fica autorizado pelo LOCADOR o remanejamento/i.test(t)){substituicoes[indice]='';continue;}
 if(/^I\s*[–-]\s*LOCADOR/.test(t))t='I – '+concordancia('locador',d.locadores).termo.toUpperCase()+': '+pessoas('locador')+'.';
 if(/^III\s*[–-]\s*LOCAT/.test(t))t='III – '+concordancia('locatario',d.locatarios).termo.toUpperCase()+': '+pessoas('locatario')+'.';
 if(/^IV\s*[–-]\s*FIADOR/.test(t)){if(d.garantia!=='fiador'){substituicoes[indice]='';continue;}t='IV – '+concordancia('fiador',d.fiadores).termo.toUpperCase()+': '+pessoas('fiador')+'.';}
 if(t.startsWith('Endereço do Imóvel:'))t='Endereço do Imóvel: '+d.endereco_imovel+(d.descricao_imovel?'. '+d.descricao_imovel:'');
 if(t.startsWith('Como aluguel mensal'))t='Como aluguel mensal, a LOCATÁRIA se obrigará a pagar, no dia '+Number(d.vencimento.slice(-2))+' de todo mês mediante '+({pix:'Pix',dinheiro:'dinheiro',boleto:'boleto bancário',cheque:'cheque',transferencia:'transferência bancária'}[d.pagamento]||d.pagamento)+', o valor de '+moeda(d.aluguel)+', '+(d.condominio_incluso?'já incluso o condomínio':'não incluso o condomínio, no valor de '+moeda(d.condominio))+(d.condominio_incluso&&d.agua_inclusa&&d.gas_incluso?' (estando a água e o gás inclusos no valor do condomínio)':'. Água '+(d.agua_inclusa?'inclusa':'não inclusa')+' e gás '+(d.gas_incluso?'incluso':'não incluso'))+'. Caso o condomínio sofra algum reajuste, o valor será repassado a LOCATÁRIA.';
 // Preserva a redação de reajuste solicitada no modelo original.
 if(d.padroes?.multa_atraso)t=t.replace('2% (dois)',d.padroes.multa_atraso+'%');
 if(d.padroes?.juros_mensal)t=t.replace('1% (um por cento)',d.padroes.juros_mensal+'%');
 if(d.padroes?.multa_rescisao)t=t.replace('03 (três) aluguéis',d.padroes.multa_rescisao.padStart(2,'0')+' aluguéis');
 t=t.replace('03 (três) aluguéis','03 aluguéis');
 if(t.startsWith('A presente locação terá o lapso temporal'))t='A presente locação terá o lapso temporal de validade de '+extenso.prazo(d.inicio,d.fim).texto+', com início em '+br(d.inicio)+' e término em '+br(d.fim)+', data a qual o imóvel deverá ser devolvido nas condições previstas no contrato, efetivando-se com a entrega das chaves, independentemente de aviso ou qualquer outra medida judicial ou extrajudicial.';
 if(/CLÁUSULA DÉCIMA SETIMA/.test(t)){substituicoes[indice]=d.garantia==='caucao'?'CLÁUSULA DÉCIMA SÉTIMA: DA CAUÇÃO':t;pulaGarantia=true;linhas.push(d.garantia==='caucao'?'CLÁUSULA DÉCIMA SÉTIMA: DA CAUÇÃO':t,tratamento(d.clausula_garantia.replaceAll('{garantia_valor}',moeda(d.garantia_valor)).replaceAll('{garantia_descricao}',d.garantia_descricao||'').replaceAll('{fiadores}',pessoas('fiador'))));continue;}
 if(pulaGarantia){if(/CLÁUSULA DÉCIMA OITAVA/.test(t))pulaGarantia=false;else continue;}
 substituicoes[indice]=tratamento(t);linhas.push(tratamento(t));
 }
 if(d.encargos)linhas.push('ENCARGOS INFORMADOS',d.encargos);if(d.clausulas)linhas.push('CONDIÇÕES ADICIONAIS',d.clausulas);
 const secoes=[];for(const t of linhas){if(/^CLÁUSULA|^ENCARGOS INFORMADOS|^CONDIÇÕES ADICIONAIS/.test(t))secoes.push({titulo:t,texto:''});else{if(!secoes.length)secoes.push({titulo:'',texto:''});const s=secoes.at(-1);s.texto+=(s.texto?'\n\n':'')+t;}}
 const pares=[...assinaturas('locatario',d.locatarios),...(d.fiadores.length?assinaturas('fiador',d.fiadores):[])];for(const p of d.testemunhas)if(p.nome)pares.push([{nome:p.nome,papel:'Testemunha'+(p.cpf?' · CPF '+p.cpf:'')}]);return {substituicoes,original:true,titulo:d.garantia==='seguro'?base[0].texto:d.garantia==='caucao'?'CONTRATO DE LOCAÇÃO RESIDENCIAL, COM CAUÇÃO':base[0].texto,subtitulo:'',secoes,local:d.cidade_assinatura+', '+br(d.assinatura),pares};
}
module.exports={gerar};
