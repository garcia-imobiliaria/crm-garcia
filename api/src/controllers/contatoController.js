const pool=require('../db/pool');
const transacao=require('../db/transacao');
const {gestao,podeVer}=require('../services/acessoImoveis');
const {filtro}=require('../services/acessoContatos');
const PAPEIS=['lead','proprietario','inquilino','fiador','comprador','corretor','captador','outro'];
const extra=require('../services/cadastroContato');
const CAMPOS=['nome','telefone','email','tipo_pessoa','cpf','cnpj','rg','conjuge_nome'];
const papeisSql=`ARRAY(SELECT DISTINCT papel FROM (
 SELECT 'lead' papel WHERE 'lead'=ANY(c.papeis) UNION ALL SELECT 'proprietario' WHERE EXISTS(SELECT 1 FROM imovel_proprietarios ip WHERE ip.contato_id=c.id) OR EXISTS(SELECT 1 FROM imoveis i WHERE i.dados_complementares->>'proprietario_id'=c.id::text)
 UNION ALL SELECT 'captador' WHERE EXISTS(SELECT 1 FROM imoveis i WHERE i.dados_complementares->>'captador_contato_id'=c.id::text)
 UNION ALL SELECT 'corretor' WHERE EXISTS(SELECT 1 FROM imoveis i WHERE i.dados_complementares->'corretores' ? c.id::text)
 UNION ALL SELECT ci.papel FROM contato_imoveis ci WHERE ci.contato_id=c.id) p ORDER BY papel)`;
const conflitosSql=`ARRAY(SELECT k FROM unnest(ARRAY['telefone','email','cpf','cnpj','rg']) k WHERE contato_chave(k,to_jsonb(c)->>k) IS NOT NULL AND EXISTS(SELECT 1 FROM contatos outro WHERE outro.id<>c.id AND contato_chave(k,to_jsonb(outro)->>k)=contato_chave(k,to_jsonb(c)->>k)))`;
async function acessivel(client,usuario,id){return (await client.query(`SELECT c.* FROM contatos c WHERE c.id=$1 AND ${filtro(usuario,'c','$2')}` ,gestao(usuario)?[id]:[id,usuario.id])).rows[0];}
async function listar(req,res,next){try{
 const tipo=String(req.query.tipo||''),busca=String(req.query.busca||'').trim(),page=Number(req.query.page||1);
 if(busca.length>150||!Number.isInteger(page)||page<1||page>10000||tipo&&!['recentes','duplicados',...PAPEIS].includes(tipo))return res.status(400).json({sucesso:false,mensagem:'Filtro de contatos inválido.'});
 const valores=gestao(req.usuario)?[]:[req.usuario.id];let where=filtro(req.usuario);
 if(busca){valores.push('%'+busca+'%');const n=valores.length;where+=` AND (c.nome ILIKE $${n} OR c.email ILIKE $${n} OR c.telefone ILIKE $${n})`;}
 if(tipo==='recentes')where+=" AND c.criado_em>=now()-interval '30 days'";
 else if(tipo==='duplicados')where+=` AND cardinality(${conflitosSql})>0`;
 else if(tipo){valores.push(tipo);where+=` AND $${valores.length}=ANY(${papeisSql})`;}
 const total=(await pool.query(`SELECT count(*)::int n FROM contatos c WHERE ${where}`,valores)).rows[0].n;
 const r=await pool.query(`SELECT c.id,c.nome,c.email,c.telefone,c.tipo_pessoa,c.criado_em,EXISTS(SELECT 1 FROM contato_conjuges cj WHERE cj.contato_id=c.id) AS possui_conjuge,EXISTS(SELECT 1 FROM contato_fotos f WHERE f.contato_id=c.id) tem_foto,${papeisSql} papeis,${conflitosSql} conflitos FROM contatos c WHERE ${where} ORDER BY lower(c.nome),c.id LIMIT 50 OFFSET $${valores.length+1}`,[...valores,(page-1)*50]);
 res.json({sucesso:true,dados:r.rows,total,page,total_paginas:Math.ceil(total/50)});
}catch(e){next(e);}}
async function detalhe(req,res,next){try{
 const c=await acessivel(pool,req.usuario,req.params.id);if(!c)return res.status(404).json({sucesso:false,mensagem:'Contato não encontrado.'});
 const meta=(await pool.query(`SELECT ${papeisSql} papeis_efetivos,${conflitosSql} conflitos FROM contatos c WHERE c.id=$1`,[c.id])).rows[0];
 const relacionados=await pool.query(`SELECT i.id,i.titulo,i.tipo_imovel,i.codigo_referencia,i.status,i.bairro,i.cidade,i.criado_por,i.visivel_corretores,
 ARRAY(SELECT DISTINCT papel FROM(SELECT 'proprietario' papel WHERE EXISTS(SELECT 1 FROM imovel_proprietarios ip WHERE ip.imovel_id=i.id AND ip.contato_id=$1) OR i.dados_complementares->>'proprietario_id'=$1::text
 UNION ALL SELECT 'captador' WHERE i.dados_complementares->>'captador_contato_id'=$1::text
 UNION ALL SELECT 'corretor' WHERE i.dados_complementares->'corretores' ? $1::text
 UNION ALL SELECT ci.papel FROM contato_imoveis ci WHERE ci.imovel_id=i.id AND ci.contato_id=$1) v) papeis
 FROM imoveis i WHERE EXISTS(SELECT 1 FROM imovel_proprietarios ip WHERE ip.imovel_id=i.id AND ip.contato_id=$1) OR i.dados_complementares->>'proprietario_id'=$1::text OR i.dados_complementares->>'captador_contato_id'=$1::text OR i.dados_complementares->'corretores' ? $1::text OR EXISTS(SELECT 1 FROM contato_imoveis ci WHERE ci.imovel_id=i.id AND ci.contato_id=$1)`,[c.id]);
 const imoveis=relacionados.rows.filter(i=>podeVer(req.usuario,i)).map(({criado_por,visivel_corretores,...i})=>i);
 const historico=(await pool.query('SELECT id,campos,texto,criado_em FROM contato_historico WHERE contato_id=$1 ORDER BY criado_em DESC,id DESC LIMIT 100',[c.id])).rows;
 const relacoes=(await pool.query(`SELECT r.id,r.tipo,r.origem,r.destino,c.id contato_id,c.nome,c.sexo FROM contato_relacoes r JOIN contatos c ON c.id=CASE WHEN r.origem=$1 THEN r.destino ELSE r.origem END WHERE (r.origem=$1 OR r.destino=$1) AND ${filtro(req.usuario,'c','$2')}`,gestao(req.usuario)?[c.id]:[c.id,req.usuario.id])).rows;
 const gerenciar_acesso=gestao(req.usuario)||c.criado_por===req.usuario.id;
 if(!gerenciar_acesso){delete c.dados_bancarios;delete c.acesso_usuarios;delete c.bloqueados;}
 res.json({sucesso:true,dados:{...c,...meta,imoveis,historico,relacoes,gerenciar_acesso,tem_foto:(await pool.query('SELECT 1 FROM contato_fotos WHERE contato_id=$1',[c.id])).rowCount>0}});
}catch(e){next(e);}}
async function salvar(req,res,next){try{
 const b=req.body||{};if(!b||Array.isArray(b))return res.status(400).json({sucesso:false,mensagem:'Dados inválidos.'});
 const d={};for(const k of CAMPOS)if(Object.hasOwn(b,k))d[k]=b[k];
 if(typeof d.nome!=='string'||d.nome.trim().length<2||d.nome.length>160)return res.status(400).json({sucesso:false,mensagem:'Informe um nome entre 2 e 160 caracteres.'});d.nome=d.nome.trim();
 for(const k of ['telefone','email','cpf','cnpj','rg','conjuge_nome'])if(Object.hasOwn(d,k)){
  if(d[k]!=null&&typeof d[k]!=='string')return res.status(400).json({sucesso:false,mensagem:`${k}: texto inválido.`});
  d[k]=d[k]?.trim()||null;
  if(d[k]?.length>({telefone:30,email:150,cpf:20,cnpj:20,rg:30,conjuge_nome:160}[k]))return res.status(400).json({sucesso:false,mensagem:`${k}: texto muito longo.`});
 }
 if(d.email&&!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(d.email)||d.telefone&&!/^[+()\d\s.-]{8,30}$/.test(d.telefone)||d.cpf&&!/^\d{11}$/.test(d.cpf.replace(/[.\s-]/g,''))||d.cnpj&&!/^[A-Z0-9]{14}$/i.test(d.cnpj.replace(/[./\s-]/g,''))||d.rg&&!/^[A-Z0-9]{2,20}$/i.test(d.rg.replace(/[.\s-]/g,'')))return res.status(400).json({sucesso:false,mensagem:'Revise telefone, e-mail e documentos.'});
 if(d.tipo_pessoa!==undefined&&!['fisica','juridica'].includes(d.tipo_pessoa)||d.papeis!==undefined&&(!Array.isArray(d.papeis)||d.papeis.some(p=>!PAPEIS.includes(p))||new Set(d.papeis).size!==d.papeis.length))return res.status(400).json({sucesso:false,mensagem:'Tipo de pessoa ou perfil inválido.'});
 try{Object.assign(d,extra.validar(b));}catch(e){return res.status(400).json({sucesso:false,mensagem:e.message});}
 const r=await transacao(async client=>{
  if(req.params.id&&!await acessivel(client,req.usuario,req.params.id))return null;
  const atual=req.params.id?await acessivel(client,req.usuario,req.params.id):null;
  if(atual&&!gestao(req.usuario)&&atual.criado_por!==req.usuario.id&&['privado','acesso_usuarios','bloqueados','dados_bancarios'].some(k=>Object.hasOwn(d,k)&&JSON.stringify(typeof d[k]==='string'&&k==='dados_bancarios'?JSON.parse(d[k]):d[k])!==JSON.stringify(atual[k])))throw Object.assign(Error('Somente o responsável ou a gestão altera privacidade e dados bancários.'),{status:403});
  const ids=[...(d.acesso_usuarios||[]),...(d.bloqueados||[])];if(ids.length&&(await client.query("SELECT id FROM usuarios WHERE id=ANY($1::uuid[]) AND perfil IN ('administrador','gerente','corretor')",[ids])).rowCount!==new Set(ids).size)throw Object.assign(Error('Usuário de acesso inválido.'),{status:400});
  const colunas=Object.keys(d);
  if(req.params.id)return (await client.query(`UPDATE contatos SET ${colunas.map((k,n)=>`${k}=$${n+1}`).join(',')} WHERE id=$${colunas.length+1} RETURNING *`,[...Object.values(d),req.params.id])).rows[0];
  return (await client.query(`INSERT INTO contatos(${colunas.join(',')},criado_por) VALUES(${colunas.map((_,n)=>'$'+(n+1)).join(',')},$${colunas.length+1}) RETURNING *`,[...Object.values(d),req.usuario.id])).rows[0];
 });if(!r)return res.status(404).json({sucesso:false,mensagem:'Contato não encontrado.'});if(!gestao(req.usuario)&&r.criado_por!==req.usuario.id){delete r.dados_bancarios;delete r.acesso_usuarios;delete r.bloqueados;}res.status(req.params.id?200:201).json({sucesso:true,dados:r});
}catch(e){if(e.status)return res.status(e.status).json({sucesso:false,mensagem:e.message});if(e.code==='23505'&&e.constraint?.startsWith('contatos_duplicado_'))return res.status(409).json({sucesso:false,mensagem:`Já existe um contato com este ${e.constraint.replace('contatos_duplicado_','')}. Revise o contato existente com a gestão.`});next(e);}}
async function historico(req,res,next){try{const texto=req.body?.texto;if(typeof texto!=='string'||!texto.trim()||texto.length>2000)return res.status(400).json({sucesso:false,mensagem:'Escreva uma atividade com até 2.000 caracteres.'});if(!await acessivel(pool,req.usuario,req.params.id))return res.status(404).json({sucesso:false,mensagem:'Contato não encontrado.'});await pool.query('INSERT INTO contato_historico(contato_id,texto,criado_por) VALUES($1,$2,$3)',[req.params.id,texto.trim(),req.usuario.id]);res.status(201).json({sucesso:true});}catch(e){next(e);}}
async function vincular(req,res,next){try{const {imovel_id,papel}=req.body||{};if(!/^[a-f0-9-]{36}$/i.test(imovel_id||'')||!['inquilino','fiador','interessado','comprador'].includes(papel))return res.status(400).json({sucesso:false,mensagem:'Vínculo inválido.'});
 const ok=await transacao(async client=>{if(!await acessivel(client,req.usuario,req.params.id))return false;const i=(await client.query('SELECT * FROM imoveis WHERE id=$1',[imovel_id])).rows[0];if(!i||!gestao(req.usuario)&&i.criado_por!==req.usuario.id)return false;
 if(req.body.remover===true)await client.query('DELETE FROM contato_imoveis WHERE contato_id=$1 AND imovel_id=$2 AND papel=$3',[req.params.id,imovel_id,papel]);
 else await client.query('INSERT INTO contato_imoveis(contato_id,imovel_id,papel) VALUES($1,$2,$3) ON CONFLICT DO NOTHING',[req.params.id,imovel_id,papel]);
 await client.query('INSERT INTO contato_historico(contato_id,texto,criado_por) VALUES($1,$2,$3)',[req.params.id,`${req.body.remover===true?'Remoção':'Inclusão'} de vínculo ${papel} · imóvel ${i.codigo_referencia}`,req.usuario.id]);return true;});res.status(ok?200:404).json({sucesso:ok,mensagem:ok?'Vínculo atualizado.':'Contato ou imóvel sem acesso.'});
}catch(e){next(e);}}
async function usuariosAcesso(req,res,next){try{res.json({sucesso:true,dados:(await pool.query("SELECT id,nome,perfil FROM usuarios WHERE ativo=true AND perfil IN ('administrador','gerente','corretor') ORDER BY nome")).rows.map(u=>({...u,atual:u.id===req.usuario.id}))});}catch(e){next(e);}}
async function relacao(req,res,next){try{const b=req.body||{};if(!extra.UUID.test(b.contato_id||'')||!extra.tipos.includes(b.tipo)||b.contato_id===req.params.id)return res.status(400).json({sucesso:false,mensagem:'Vínculo inválido.'});
 const ok=await transacao(async client=>{if(!await acessivel(client,req.usuario,req.params.id)||!await acessivel(client,req.usuario,b.contato_id))return false;
 if(b.remover)await client.query('DELETE FROM contato_relacoes WHERE ((origem=$1 AND destino=$2) OR (origem=$2 AND destino=$1)) AND tipo=$3',[req.params.id,b.contato_id,b.tipo]);
 else await client.query('INSERT INTO contato_relacoes(origem,destino,tipo) VALUES($1,$2,$3) ON CONFLICT DO NOTHING',[req.params.id,b.contato_id,b.tipo]);
 for(const id of [req.params.id,b.contato_id])await client.query('INSERT INTO contato_historico(contato_id,texto,criado_por) VALUES($1,$2,$3)',[id,(b.remover?'Remoção':'Inclusão')+' de vínculo pessoal: '+b.tipo,req.usuario.id]);return true;});res.status(ok?200:404).json({sucesso:ok,mensagem:ok?'Vínculo atualizado.':'Contato não encontrado.'});}catch(e){if(e.code==='23505'&&e.constraint==='contato_conjuges_pkey')return res.status(409).json({sucesso:false,mensagem:'Uma das pessoas já possui cônjuge vinculado.'});next(e);}}
async function conjuges(req,res,next){try{const c=await acessivel(pool,req.usuario,req.params.id);if(!c)return res.status(404).json({sucesso:false,mensagem:'Contato não encontrado.'});const existente=(await pool.query('SELECT parceiro_id FROM contato_conjuges WHERE contato_id=$1',[c.id])).rows[0];const atual=existente?await acessivel(pool,req.usuario,existente.parceiro_id):null;const opcoes=(await pool.query("SELECT c.id,c.nome FROM contatos c WHERE c.id<>$1 AND c.tipo_pessoa='fisica' AND NOT EXISTS(SELECT 1 FROM contato_conjuges cj WHERE cj.contato_id=c.id) AND "+filtro(req.usuario,'c','$2')+' ORDER BY c.nome',gestao(req.usuario)?[c.id]:[c.id,req.usuario.id])).rows;res.json({sucesso:true,dados:{conjuge_id:atual?.id||null,possui_conjuge:!!existente,sem_acesso:!!existente&&!atual,opcoes:existente?[]:opcoes}});}catch(e){next(e);}}
module.exports={conjuges,listar,detalhe,salvar,historico,vincular,relacao,usuariosAcesso};
