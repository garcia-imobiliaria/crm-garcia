const pool=require('../db/pool');
const transacao=require('../db/transacao');
const {filtro}=require('../services/acessoContatos');
const {gestao}=require('../services/acessoImoveis');
const {extensaoImagem}=require('../services/arquivosLocais');
const UUID=/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const colunas='id,nome,tipo,mime,criado_em,octet_length(conteudo) tamanho';
async function acesso(client,req){return (await client.query(`SELECT c.id FROM contatos c WHERE c.id=$1 AND ${filtro(req.usuario,'c','$2')} FOR UPDATE`,gestao(req.usuario)?[req.params.id]:[req.params.id,req.usuario.id])).rows.length>0;}
const ausente=res=>res.status(404).json({sucesso:false,mensagem:'Contato ou documento não encontrado.'});
async function registro(client,req,texto){await client.query('INSERT INTO contato_historico(contato_id,texto,criado_por) VALUES($1,$2,$3)',[req.params.id,texto,req.usuario.id]);}
async function listar(req,res,next){try{
 const dados=await transacao(async c=>{if(!await acesso(c,req))return null;return (await c.query(`SELECT ${colunas} FROM contato_documentos WHERE contato_id=$1 ORDER BY criado_em DESC,id`,[req.params.id])).rows;});
 if(!dados)return ausente(res);res.json({sucesso:true,dados});
}catch(e){next(e);}}
async function enviar(req,res,next){try{
 const mime=req.get('content-type')?.split(';')[0].toLowerCase(),b=req.body;
 const pdf=Buffer.isBuffer(b)&&b.length>=12&&b.length<=10485760&&b.subarray(0,5).toString()==='%PDF-'&&b.subarray(-1024).toString().includes('%%EOF');
 if(mime==='application/pdf'?!pdf:!extensaoImagem(b,mime))return res.status(400).json({sucesso:false,mensagem:'Envie PDF, JPEG, PNG ou WebP válido, até 10 MB.'});
 const {tipo}=req.query;
 let nome;try{nome=decodeURIComponent(req.get('x-file-name')||'');}catch{return res.status(400).json({sucesso:false,mensagem:'Nome de arquivo inválido.'});}
 if(typeof nome!=='string'||!nome.trim()||nome.length>160||/[\\/\x00-\x1f\x7f]/.test(nome)||!['identidade','residencia','renda','outros'].includes(tipo))return res.status(400).json({sucesso:false,mensagem:'Informe uma categoria e um nome de arquivo válido.'});
 const resultado=await transacao(async c=>{
  if(!await acesso(c,req))return null;
  if((await c.query('SELECT count(*)::int n FROM contato_documentos WHERE contato_id=$1',[req.params.id])).rows[0].n>=50)return {limite:true};
  const r=await c.query(`INSERT INTO contato_documentos(contato_id,nome,tipo,mime,conteudo,criado_por) VALUES($1,$2,$3,$4,$5,$6) RETURNING ${colunas}`,[req.params.id,nome.trim(),tipo,mime,b,req.usuario.id]);
  await registro(c,req,`Documento anexado: ${tipo} · ${r.rows[0].id}`);return r.rows[0];
 });
 if(!resultado)return ausente(res);if(resultado.limite)return res.status(409).json({sucesso:false,mensagem:'Limite de 50 documentos por contato.'});res.status(201).json({sucesso:true,dados:resultado});
}catch(e){next(e);}}
async function ler(req,res,next){try{
 if(!UUID.test(req.params.documentoId))return ausente(res);
 const d=await transacao(async c=>{if(!await acesso(c,req))return null;const r=(await c.query('SELECT nome,mime,conteudo FROM contato_documentos WHERE id=$1 AND contato_id=$2',[req.params.documentoId,req.params.id])).rows[0];if(r)await registro(c,req,`Documento consultado: ${req.params.documentoId}`);return r;});
 if(!d)return ausente(res);
 res.set({'Content-Type':d.mime,'Content-Disposition':`${req.query.visualizar==='1'?'inline':'attachment'}; filename="documento"; filename*=UTF-8''${encodeURIComponent(d.nome).replace(/'/g,'%27')}`,'Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Content-Security-Policy':"default-src 'none'; sandbox"});res.send(d.conteudo);
}catch(e){next(e);}}
async function remover(req,res,next){try{
 if(!UUID.test(req.params.documentoId))return ausente(res);
 const ok=await transacao(async c=>{if(!await acesso(c,req))return false;const r=await c.query('DELETE FROM contato_documentos WHERE id=$1 AND contato_id=$2 RETURNING id',[req.params.documentoId,req.params.id]);if(r.rowCount)await registro(c,req,`Documento excluído: ${req.params.documentoId}`);return r.rowCount>0;});
 if(!ok)return ausente(res);res.json({sucesso:true});
}catch(e){next(e);}}
async function foto(req,res,next){try{
 if(req.method==='PUT'&&(!Buffer.isBuffer(req.body)||req.body.length>2097152||!extensaoImagem(req.body,req.get('content-type')?.split(';')[0])))return res.status(400).json({sucesso:false,mensagem:'Envie JPEG, PNG ou WebP de até 2 MB.'});
 const r=await transacao(async c=>{if(!await acesso(c,req))return null;if(req.method==='PUT'){await c.query('INSERT INTO contato_fotos(contato_id,mime,conteudo) VALUES($1,$2,$3) ON CONFLICT(contato_id) DO UPDATE SET mime=excluded.mime,conteudo=excluded.conteudo,atualizado_em=now()',[req.params.id,req.get('content-type').split(';')[0],req.body]);await registro(c,req,'Foto do contato atualizada');return {ok:true};}if(req.method==='DELETE'){await c.query('DELETE FROM contato_fotos WHERE contato_id=$1',[req.params.id]);await registro(c,req,'Foto do contato removida');return {ok:true};}return (await c.query('SELECT mime,conteudo FROM contato_fotos WHERE contato_id=$1',[req.params.id])).rows[0];});if(!r)return ausente(res);if(req.method==='GET'){res.set({'Content-Type':r.mime,'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'});return res.send(r.conteudo);}res.json({sucesso:true});
}catch(e){next(e);}}
module.exports={listar,enviar,ler,remover,foto};

