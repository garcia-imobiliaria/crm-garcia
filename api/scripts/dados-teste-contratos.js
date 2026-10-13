const {createHash,randomInt}=require('node:crypto');
const pool=require('../src/db/pool');
const transacao=require('../src/db/transacao');
const idTeste=chave=>{const h=createHash('sha256').update('garcia-contratos-teste-20261013:'+chave).digest('hex');return h.slice(0,8)+'-'+h.slice(8,12)+'-4'+h.slice(13,16)+'-a'+h.slice(17,20)+'-'+h.slice(20,32);};
function cpfTeste(i){let s='98765'+String(i).padStart(4,'0');for(const peso of [10,11]){const soma=[...s].reduce((a,n,j)=>a+Number(n)*(peso-j),0),r=(soma*10)%11;s+=r===10?'0':String(r);}return s;}
const chavesPessoas=[...Array.from({length:10},(_,i)=>'solteiro-'+(i+1)),...Array.from({length:6},(_,i)=>['casal-'+(i+1)+'-a','casal-'+(i+1)+'-b']).flat(),...Array.from({length:3},(_,i)=>'viuvo-'+(i+1))];
const idsPessoas=chavesPessoas.map(idTeste),idsImoveis=Array.from({length:10},(_,i)=>idTeste('imovel-'+(i+1)));
async function usuario(db,id){const r=await db.query("SELECT id,perfil FROM usuarios WHERE ativo=true AND perfil IN ('administrador','gerente') AND ($1::uuid IS NULL OR id=$1) ORDER BY criado_em LIMIT 1",[id||null]);if(!r.rows[0])throw Error('Informe um administrador/gerente ativo com --usuario=UUID.');return r.rows[0];}
async function inserir(usuarioId){
 return transacao(async db=>{
  await db.query('SELECT pg_advisory_xact_lock(74192013)');const u=await usuario(db,usuarioId);let novosContatos=0,novosImoveis=0;
  for(const [index,chave] of chavesPessoas.entries()){
   const i=index+1,id=idTeste(chave),feminino=i%2===0,sexo=feminino?'feminino':'masculino';
   if((await db.query('SELECT id FROM contatos WHERE id=$1',[id])).rowCount)continue;
   const casado=chave.startsWith('casal'),viuvo=chave.startsWith('viuvo');
   const nome='TESTE '+(casado?'Casal '+chave.split('-')[1]+' '+chave.split('-')[2].toUpperCase():viuvo?'Viúvo '+chave.split('-')[1]:'Solteiro '+chave.split('-')[1]);
   const endereco={cep:'58000-000',logradouro:'Rua Fictícia de Testes',numero:String(100+i),complemento:'Apartamento '+i,bairro:'Bairro de Testes',cidade:'João Pessoa',estado:'PB'};
   const email='contrato.teste.'+i+'@example.invalid',telefone='+558399500'+String(i).padStart(4,'0');
   const dadosBancarios={banco:'001',agencia:'0001',conta:String(10000+i)+'-0',tipo_conta:'corrente',titular:nome,pix_tipo:'email',pix:email};
   await db.query(`INSERT INTO contatos(id,nome,tipo_pessoa,telefone,telefones,email,cpf,rg,orgao_expedidor,sexo,nacionalidade,estado_civil,profissao,endereco,endereco_completo,dados_bancarios,papeis,privado,criado_por)
    VALUES($1,$2,'fisica',$3,$4,$5,$6,$7,'SSP/PB',$8,$9,$10,$11,$12,$13,$14,ARRAY['proprietario','inquilino','fiador'],true,$15)`,
    [id,nome,telefone,JSON.stringify([{numero:telefone,ddi:'55'}]),email,cpfTeste(i),'TESTE'+String(i).padStart(6,'0'),sexo,feminino?'Brasileira':'Brasileiro',(casado?'casad':viuvo?'viúv':'solteir')+(feminino?'a':'o'),'Profissional de testes',JSON.stringify(endereco),`Rua Fictícia de Testes, nº ${100+i}, Apto. ${i}, Bairro de Testes, João Pessoa/PB, CEP 58000-000`,JSON.stringify(dadosBancarios),u.id]);
   novosContatos++;
  }
  for(let i=1;i<=6;i++)await db.query("INSERT INTO contato_relacoes(origem,destino,tipo) VALUES($1,$2,'conjuge') ON CONFLICT DO NOTHING",[idTeste('casal-'+i+'-a'),idTeste('casal-'+i+'-b')]);
  for(let i=1;i<=10;i++){
   const id=idTeste('imovel-'+i);
   if((await db.query('SELECT id FROM imoveis WHERE id=$1',[id])).rowCount)continue;
   await db.query(`INSERT INTO imoveis(id,codigo_referencia,titulo,descricao,tipo_imovel,finalidade,status,logradouro,numero,complemento,bairro,cidade,estado,cep,valor_aluguel,valor_condominio,valor_iptu,area_util,area_total,quartos,suites,banheiros,vagas_garagem,mobiliado,aceita_pet,publicado_site,publicar_portais,visivel_corretores,criado_por)
    VALUES($1,$2,$3,'IMÓVEL FICTÍCIO PARA TESTES DE CONTRATOS. Sem oferta comercial.','apartamento','aluguel','disponivel','Rua Fictícia de Locação',$4,$5,'Bairro de Testes','João Pessoa','PB','58000-000',$6,$7,100,70,85,2,1,2,1,false,true,false,false,false,$8)`,
    [id,'TESTE-LOC-'+String(i).padStart(2,'0'),'Aluguel '+i,String(200+i),'Apartamento '+i,1200+i*100,200+i*10,u.id]);
   await db.query('INSERT INTO imovel_proprietarios(imovel_id,contato_id,percentual) VALUES($1,$2,100)',[id,idTeste('solteiro-'+i)]);novosImoveis++;
  }
  return {novosContatos,novosImoveis,solteiros:10,casais:6,viuvos:3,totalContatos:25,totalImoveis:10};
 });
}
function escolher(lista){if(!lista.length)throw Error('Não há registros de teste disponíveis. Execute npm run teste:dados.');return lista[randomInt(lista.length)];}
async function prepararContrato(garantia='fiador',usuarioId){
 if(!['fiador','seguro','caucao'].includes(garantia))throw Error('Garantia: fiador, seguro ou caucao.');
 const u=await usuario(pool,usuarioId);
 const imovel=escolher((await pool.query('SELECT i.* FROM imoveis i WHERE i.id=ANY($1::uuid[]) AND NOT EXISTS(SELECT 1 FROM contratos_base c WHERE c.imovel_id=i.id AND c.excluido_em IS NULL)',[idsImoveis])).rows);
 const pessoas=(await pool.query('SELECT * FROM contatos WHERE id=ANY($1::uuid[])',[idsPessoas])).rows;
 const conjuges=(await pool.query('SELECT contato_id,parceiro_id FROM contato_conjuges WHERE contato_id=ANY($1::uuid[])',[idsPessoas])).rows;
 const dono=(await pool.query('SELECT contato_id FROM imovel_proprietarios WHERE imovel_id=$1',[imovel.id])).rows[0];
 const usados=new Set();
 function pessoa(c,comConjuge=true){if(!c)throw Error('Proprietário de teste ausente.');usados.add(c.id);const d={...c,contato_id:c.id,tratamento:c.sexo,endereco:c.endereco_completo};delete d.id;if(comConjuge){const parceiro=conjuges.find(x=>x.contato_id===c.id)?.parceiro_id;if(parceiro)d.conjuge=pessoa(pessoas.find(p=>p.id===parceiro),false);}return d;}
 const locador=pessoa(pessoas.find(p=>p.id===dono?.contato_id));
 const disponiveis=()=>pessoas.filter(p=>!usados.has(p.id)&&!usados.has(conjuges.find(c=>c.contato_id===p.id)?.parceiro_id));
 const locatario=pessoa(escolher(disponiveis())),fiadores=garantia==='fiador'?[pessoa(escolher(disponiveis()))]:[];
 const cfg=(await pool.query('SELECT * FROM contrato_configuracao WHERE id=1')).rows[0];if(!cfg)throw Error('Configuração padrão ausente.');
 const parts=new Intl.DateTimeFormat('en-CA',{timeZone:'America/Sao_Paulo',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date());
 const inicio=['year','month','day'].map(k=>parts.find(p=>p.type===k).value).join('-');
 const fimDate=new Date(inicio+'T12:00:00Z');fimDate.setUTCFullYear(fimDate.getUTCFullYear()+1);const fim=fimDate.toISOString().slice(0,10);
 const raw={titulo:'TESTE — '+imovel.titulo,modalidade:'locacao',modelo_original:2,versao_formulario:2,imovel_id:imovel.id,locadores:[locador],locatarios:[locatario],fiadores,testemunhas:[],endereco_imovel:[imovel.logradouro,imovel.numero,imovel.complemento,imovel.bairro,imovel.cidade,imovel.estado,imovel.cep].join(', '),descricao_imovel:'Imóvel fictício para testes.',inicio,fim,assinatura:inicio,vencimento:inicio,cidade_assinatura:'João Pessoa',aluguel:String(imovel.valor_aluguel),condominio:String(imovel.valor_condominio),condominio_incluso:true,agua_inclusa:true,gas_incluso:true,garantia,garantia_valor:garantia==='caucao'?String(Number(imovel.valor_aluguel)*3):'',garantia_descricao:'Dados fictícios para testes internos.',pagamento:'pix',indice_reajuste:cfg.dados.indice_reajuste,padroes:cfg.dados,configuracao_versao:cfg.versao,clausula_garantia:cfg.dados['clausula_'+garantia],clausulas:'',encargos:'',uso:'Residencial'};
 const modelo=require('../src/services/contratoBase'),dados=modelo.validar(raw),pendencias=modelo.pendencias(dados);if(pendencias.length)throw Error(pendencias.join(' '));
 return {usuario:u,dados};
}
async function main(){
 const valor=k=>process.argv.find(v=>v.startsWith('--'+k+'='))?.split('=')[1];
 if(process.argv.includes('--contrato')){
  const p=await prepararContrato(valor('garantia')||'fiador',valor('usuario'));
  if(process.argv.includes('--validar'))return console.log('Dados válidos. Nenhum contrato criado.',p.dados.titulo);
  const r=await require('../src/controllers/contratoController').persistir(p.usuario,p.dados);
  console.log('Contrato de teste criado:',r.id);console.log('Editar: http://localhost:3001/contratos/'+r.id);console.log('PDF: http://localhost:3001/contratos/'+r.id+'/visualizar');
 }else console.log(JSON.stringify(await inserir(valor('usuario')),null,2));
}
if(require.main===module)main().catch(e=>{console.error(e.constraint==='contratos_base_imovel_ativo'?'O imóvel foi utilizado por outro contrato. Execute novamente.':e.message);process.exitCode=1;}).finally(()=>pool.end());
module.exports={inserir,prepararContrato,idTeste,idsPessoas,idsImoveis,cpfTeste};
