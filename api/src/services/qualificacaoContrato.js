const inicialMinuscula=valor=>{const s=String(valor||'').trim();return s?s[0].toLocaleLowerCase('pt-BR')+s.slice(1):'';};
const primeiro=valor=>Array.isArray(valor)?valor.find(Boolean):valor;
function unico(valor,tipo){
 const v=primeiro(valor);if(!v)return '';
 const texto=String(typeof v==='object'?(v.numero||v.email||v.endereco||''):v).trim();
 if(tipo==='email')return texto.split(/[;,\s]+/).find(Boolean)||'';
 if(tipo==='telefone')return texto.split(/\s*[/;\n]\s*|\s*,\s*/).find(Boolean)||'';
 return texto.split(/\r?\n\s*\r?\n/)[0];
}
const cpf=valor=>String(valor||'').replace(/\D/g,'').replace(/^(\d{3})(\d{3})(\d{3})(\d{2})$/,'$1.$2.$3-$4');
function qualificar(p){
 const identidade=q=>[q.nome,inicialMinuscula(q.nacionalidade),q.estado_civil,inicialMinuscula(q.profissao),q.tipo_pessoa==='juridica'?'inscrita no CNPJ nº '+q.cnpj+'; representada por '+q.representante:(q.tratamento==='feminino'?'inscrita':'inscrito')+' no '+(q.rg?'RG nº '+q.rg+(q.orgao_expedidor?' '+q.orgao_expedidor:'')+' e ':'')+'CPF nº '+cpf(q.cpf)].filter(Boolean).join(', ');
 let texto=identidade(p);
 if(p.conjuge)texto+=', e '+(p.conjuge.tratamento==='feminino'?'sua':'seu')+' cônjuge '+identidade(p.conjuge);
 const contato=campo=>unico(p[campo],campo)||unico(p.conjuge?.[campo],campo);
 const endereco=contato('endereco'),telefone=contato('telefone'),email=contato('email');
 if(endereco)texto+=', '+(p.conjuge?'residentes e domiciliados à ':p.tratamento==='feminino'?'residente e domiciliada à ':'residente e domiciliado à ')+endereco;
 if(telefone)texto+=', telefone para contato '+telefone;
 if(email)texto+=', e-mail: '+email;
 return texto;
}
module.exports={qualificar,unico,inicialMinuscula,cpf};
