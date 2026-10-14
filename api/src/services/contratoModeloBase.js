// Modelo editável independente de contatos, imóveis e configurações do banco.
const campo=nome=>'['+nome+']';
const pessoa=papel=>campo('NOME COMPLETO '+papel)+', '+campo('NACIONALIDADE '+papel)+', '+campo('ESTADO CIVIL '+papel)+', '+campo('PROFISSÃO '+papel)+', RG nº '+campo('RG '+papel+' — SE HOUVER')+' '+campo('ÓRGÃO EXPEDIDOR — SE HOUVER')+', CPF/CNPJ nº '+campo('CPF OU CNPJ '+papel)+', '+campo('QUALIFICAÇÃO DO CÔNJUGE OU REPRESENTANTE — SE APLICÁVEL');
const contato=papel=>', residente(s) à '+campo('ENDEREÇO COMPLETO '+papel)+', telefone '+campo('TELEFONE '+papel)+', e-mail '+campo('E-MAIL '+papel);
const dinheiro=nome=>'R$ '+campo(nome)+' ('+campo(nome+' POR EXTENSO')+')';
const assinatura=(papel,conjuge=true)=>[{nome:campo('NOME COMPLETO '+papel),papel:papel.replace(/^DO |^DA /,''),documento:'CPF/CNPJ: '+campo('CPF OU CNPJ '+papel)},...(conjuge?[{nome:campo('NOME DO CÔNJUGE — SE HOUVER'),papel:'Cônjuge',documento:'CPF: '+campo('CPF DO CÔNJUGE — SE HOUVER')}]:[])];
function preparar(modalidade,garantia){
 if(!['locacao','venda'].includes(modalidade)||modalidade==='locacao'&&!['fiador','seguro','caucao'].includes(garantia))throw Object.assign(Error('Selecione Locação (Fiador, Seguro-fiança ou Caução) ou Venda (Herdeiros). Temporada usa somente arquivos externos.'),{status:400});
 const venda=modalidade==='venda',seguro=garantia==='seguro',base=require('../modelos/'+(venda?'herdeiros':seguro?'loft':'fiador')+'.json');
 const c={substituicoes:Object.fromEntries(base.map(p=>[p.indice,p.texto])),titulo:base[0].texto,local:campo('CIDADE DE ASSINATURA')+', '+campo('DATA DE ASSINATURA')+' ('+campo('DATA DE ASSINATURA POR EXTENSO')+')',pares:[],modeloBase:true,nomes:[],dataIndice:venda?61:seguro?142:118,semAdministradora:venda};
 const s=c.substituicoes;
 if(venda){
  Object.assign(s,{4:pessoa('DO VENDEDOR')+contato('DO VENDEDOR')+'. '+campo('ADICIONAR DEMAIS VENDEDORES E RESPECTIVOS CÔNJUGES, SE HOUVER'),5:'',7:pessoa('DO COMPRADOR')+contato('DO COMPRADOR'),8:'',13:'IMÓVEL: '+campo('ENDEREÇO COMPLETO E DADOS DA CERTIDÃO DO IMÓVEL'),19:campo('NOMES, PERCENTUAIS E VALORES NUMÉRICOS E POR EXTENSO DA DIVISÃO DO SINAL'),20:'',21:'',27:campo('TITULARES, BANCOS, AGÊNCIAS, CONTAS E CHAVES PIX DOS VENDEDORES'),28:'',29:'',37:campo('NOMES, PERCENTUAIS E VALORES NUMÉRICOS E POR EXTENSO DA DIVISÃO DO SALDO'),38:'',39:''});
  s[12]=s[12].replace('do Sr. nome completo portador do CPF sob nº xxx e sua esposa, Sra. nome completo, portadora do CPF sob nº xxx','de '+campo('NOMES COMPLETOS E CPF DOS FALECIDOS — ESPÓLIO'));
  for(const i of [15,41])s[i]=s[i].replace(/R\$\s*xxx \(xxx (?:por )?extenso\)/g,dinheiro('VALOR TOTAL DA VENDA'));
  s[17]=s[17].replace('R$ xxx (xxx por extenso)',dinheiro('VALOR DO SINAL'));
  for(const n of ['VALOR LÍQUIDO DO SINAL AOS VENDEDORES','VALOR TOTAL DA COMISSÃO','COMISSÃO DOS VENDEDORES'])s[18]=s[18].replace('R$ xxx (xxx por extenso)',dinheiro(n));
  s[23]=s[23].replace('xxx (xxx por extenso)',dinheiro('VALOR TOTAL DA COMISSÃO'));
  s[31]=s[31].replace('R$xxx (xxx por extenso)',dinheiro('VALOR DO SALDO')).replace('do Sr. nome completo e de sua esposa, a Sra. nome completo','de '+campo('NOMES COMPLETOS DOS FALECIDOS — ESPÓLIO'));
  s[43]=s[43].replace('R$ xxx (xxx por extenso)',dinheiro('VALOR TOTAL DA COMISSÃO'));
  s[47]=s[47].replace('xxx (xxx por extenso)',campo('PRAZO DA POSSE EM DIAS')+' ('+campo('PRAZO DA POSSE POR EXTENSO')+')');
  s[58]=s[58].replace('xx dias',campo('PRAZO DA POSSE EM DIAS')+' ('+campo('PRAZO DA POSSE POR EXTENSO')+') dias');
  c.pares=[assinatura('DO VENDEDOR'),assinatura('DO COMPRADOR')];
 }else{
  for(const p of base){let t=p.texto;
   if(/^I\s*[–-]\s*LOCADOR/.test(t))t='I – LOCADOR: '+pessoa('DO LOCADOR')+'.';
   if(/^III\s*[–-]\s*LOCAT/.test(t))t='III – LOCATÁRIO: '+pessoa('DO LOCATÁRIO')+', telefone '+campo('TELEFONE DO LOCATÁRIO')+', e-mail '+campo('E-MAIL DO LOCATÁRIO')+'.';
   if(/^IV\s*[–-]\s*FIADOR/.test(t))t=garantia==='fiador'?'IV – FIADOR: '+pessoa('DO FIADOR')+contato('DO FIADOR')+'.':'';
   if(/declara receber uma Tag do portão|Parágrafo Único: Fica autorizado pelo LOCADOR o remanejamento/i.test(t))t='';
   if(t.startsWith('Endereço do Imóvel:'))t='Endereço do Imóvel: '+campo('ENDEREÇO COMPLETO DO IMÓVEL')+'. '+campo('DESCRIÇÃO COMPLEMENTAR DO IMÓVEL — SE HOUVER');
   if(t.startsWith('Como aluguel mensal'))t='Como aluguel mensal, o LOCATÁRIO se obrigará a pagar, no dia '+campo('DIA DO VENCIMENTO')+' de todo mês mediante '+campo('FORMA DE PAGAMENTO')+', o valor de '+dinheiro('VALOR DO ALUGUEL')+'. Condomínio: '+campo('INCLUSO OU NÃO INCLUSO')+', valor '+dinheiro('VALOR DO CONDOMÍNIO — SE APLICÁVEL')+'. Água: '+campo('INCLUSA OU NÃO INCLUSA')+'. Gás: '+campo('INCLUSO OU NÃO INCLUSO')+'. Caso o condomínio sofra algum reajuste, o valor será repassado ao LOCATÁRIO.';
   if(t.startsWith('A presente locação terá'))t='A presente locação terá o lapso temporal de validade de '+campo('PRAZO EM MESES E DIAS')+' ('+campo('PRAZO POR EXTENSO')+'), com início em '+campo('DATA DE INÍCIO')+' ('+campo('DATA DE INÍCIO POR EXTENSO')+') e término em '+campo('DATA DE TÉRMINO')+' ('+campo('DATA DE TÉRMINO POR EXTENSO')+'), data a qual o imóvel deverá ser devolvido nas condições previstas no contrato, efetivando-se com a entrega das chaves, independentemente de aviso ou qualquer outra medida judicial ou extrajudicial.';
   t=t.replace('(IGPM ou IGP ou IPC, etc.)',campo('ÍNDICE DE REAJUSTE')).replace('2% (dois)',campo('PERCENTUAL DA MULTA POR ATRASO')).replace('1% (um por cento)',campo('PERCENTUAL DOS JUROS MENSAIS')).replace('03 (três) aluguéis',campo('MULTA RESCISÓRIA EM ALUGUÉIS'));
   s[p.indice]=t;
  }
  if(garantia==='caucao'){
   c.titulo='CONTRATO DE LOCAÇÃO RESIDENCIAL, COM CAUÇÃO';s[102]='CLÁUSULA DÉCIMA SÉTIMA: DA CAUÇÃO';
   for(const p of base.filter(p=>p.indice>102&&p.indice<108))s[p.indice]='';
   s[104]=campo('TEXTO DA CLÁUSULA DE CAUÇÃO')+' Valor: '+dinheiro('VALOR DA CAUÇÃO')+'. '+campo('CONDIÇÕES DA CAUÇÃO');
  }
  c.enderecoImovel=campo('ENDEREÇO COMPLETO DO IMÓVEL');
  c.pares=[assinatura('DO LOCATÁRIO'),...(garantia==='fiador'?[assinatura('DO FIADOR')]:[])];
 }
 c.pares.push([{nome:campo('NOME COMPLETO DA TESTEMUNHA 1'),papel:'Testemunha',documento:'CPF: '+campo('CPF DA TESTEMUNHA 1')},{nome:campo('NOME COMPLETO DA TESTEMUNHA 2'),papel:'Testemunha',documento:'CPF: '+campo('CPF DA TESTEMUNHA 2')}]);
 c.nomes=c.pares.flat().map(p=>p.nome);
 // Nenhum "xxx" ou exemplo do arquivo original pode sobreviver no modelo para download.
 if(Object.values(s).some(t=>/\bxxx?\b|nome completo pessoa/i.test(t)))throw Error('Modelo base contém variável não mapeada.');
 return {conteudo:c,modelo:venda?'venda':seguro?'seguro':'fiador',nome:'Contrato base - '+(venda?'Venda herdeiros':garantia==='seguro'?'Locação seguro-fiança':garantia==='caucao'?'Locação caução':'Locação fiador')+'.docx'};
}
async function baixar(modalidade,garantia){const p=preparar(modalidade,garantia);return {buffer:await require('./conversaoWord').renderizar(p.conteudo,p.modelo),nome:p.nome};}
module.exports={preparar,baixar};
