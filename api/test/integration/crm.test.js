const { test, before, after, mock } = require('node:test');
const assert = require('node:assert/strict');
const { randomBytes, createHash } = require('node:crypto');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const pastaFotosTeste = fs.mkdtempSync(path.join(os.tmpdir(), 'crm-fotos-teste-'));
process.env.UPLOAD_DIR = pastaFotosTeste;
const { Pool } = require('pg');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const pool = require('../../src/db/pool');
const migrar = require('../../scripts/migrar');
const { gravarImovel } = require('../../importar-imoveis');

// Todas as escritas são restritas a um schema criado exclusivamente por este teste.
const schema = `crm_teste_${randomBytes(8).toString('hex')}`;
const admin = new Pool({ ...pool.options, password: pool.options.password, max: 1 });
pool.options.options = `-c search_path=${schema}`;
process.env.JWT_SECRET = randomBytes(48).toString('hex');
process.env.LOGIN_TERMOS_URL = 'https://teste.example/termos';
process.env.LOGIN_PRIVACIDADE_URL = 'https://teste.example/privacidade';
process.env.LOGIN_LEGAL_REVISAO = 'teste-1';
const { configLogin } = require('../../src/services/configLogin');
const aceiteLogin = () => ({ aceite_legal: true, versao_legal: configLogin().versao });
const app = require('../../src/app');
let server, base;
const tokens = {}, usuarios = {};
const senha = 'Senha-de-teste-123';

test('documentos de contatos protegem acesso, conteúdo e exclusão',async()=>{
 const contato=(await request('/contatos','gerente','POST',{nome:'Contato documental QA'})).dados.dados;
 const url=`/contatos/${contato.id}/documentos`;
 const q=new URLSearchParams({tipo:'renda'});
 const pdf=Buffer.from('%PDF-1.4\nDocumento de teste\n%%EOF');
 const upload=(perfil,b=pdf,query=q,mime='application/pdf')=>fetch(base+'/api'+url+'?'+query,{method:'POST',headers:{'Content-Type':mime,'X-File-Name':'Teste.pdf',...(perfil?{Authorization:'Bearer '+tokens[perfil]}:{})},body:b});
 assert.equal((await upload(null)).status,401);
 for(const p of ['marketing','financeiro'])assert.equal((await upload(p)).status,403);
 assert.equal((await upload('corretor')).status,404);
 assert.equal((await upload('gerente',Buffer.from('<html>falso</html>'))).status,400);
 assert.equal((await upload('gerente',pdf,new URLSearchParams({tipo:'invalido'}))).status,400);
 const up=await upload('gerente');assert.equal(up.status,201);const d=(await up.json()).dados;assert.equal(d.conteudo,undefined);
 const lista=await request(url,'gerente');assert.equal(lista.dados.dados.length,1);assert.equal(lista.dados.dados[0].conteudo,undefined);
 assert.equal((await request(url,'corretor')).status,404);
 const baixar=p=>fetch(base+'/api'+url+'/'+d.id,{headers:{Authorization:'Bearer '+tokens[p]}});
 assert.equal((await baixar('corretor')).status,404);assert.equal((await baixar('marketing')).status,403);
 const r=await baixar('gerente');assert.equal(r.status,200);assert.equal(r.headers.get('cache-control'),'no-store');assert.match(r.headers.get('content-disposition'),/^attachment/);assert.deepEqual(Buffer.from(await r.arrayBuffer()),pdf);
 const inline=await fetch(base+'/api'+url+'/'+d.id+'?visualizar=1',{headers:{Authorization:'Bearer '+tokens.gerente}});
 assert.equal(inline.status,200);assert.match(inline.headers.get('content-disposition'),/^inline/);
 const {excluirVencidos}=require('../../src/services/retencaoDocumentosContatos');
 await pool.query("UPDATE contato_documentos SET sem_vinculo_desde=now()-interval '44 days' WHERE id=$1",[d.id]);
 assert.equal(await excluirVencidos(),0);
 const vinculado=await criar('gerente');
 await pool.query("INSERT INTO contato_imoveis(contato_id,imovel_id,papel) VALUES($1,$2,'inquilino')",[contato.id,vinculado.id]);
 assert.equal((await pool.query('SELECT sem_vinculo_desde FROM contato_documentos WHERE id=$1',[d.id])).rows[0].sem_vinculo_desde,null);
 await pool.query("UPDATE contato_documentos SET sem_vinculo_desde=now()-interval '46 days' WHERE id=$1",[d.id]);
 assert.equal(await excluirVencidos(),0);
 await pool.query('UPDATE contato_documentos SET sem_vinculo_desde=NULL WHERE id=$1',[d.id]);
 await pool.query('DELETE FROM contato_imoveis WHERE contato_id=$1',[contato.id]);
 const inicio=(await pool.query('SELECT sem_vinculo_desde FROM contato_documentos WHERE id=$1',[d.id])).rows[0].sem_vinculo_desde;
 assert.ok(Date.now()-new Date(inicio).getTime()<10000);
 const vencido=await upload('gerente');assert.equal(vencido.status,201);const vencidoId=(await vencido.json()).dados.id;
 await pool.query("UPDATE contato_documentos SET sem_vinculo_desde=now()-interval '46 days' WHERE id=$1",[vencidoId]);
 assert.equal(await excluirVencidos(),1);
 assert.equal((await pool.query('SELECT id FROM contato_documentos WHERE id=$1',[vencidoId])).rowCount,0);
 const outro=(await request('/contatos','gerente','POST',{nome:'Outro contato documental QA'})).dados.dados;
 assert.equal((await request(`/contatos/${outro.id}/documentos/${d.id}`,'gerente')).status,404);
 assert.equal((await fetch(base+'/publico/documentos/'+d.id)).status,404);
 assert.equal((await request(url+'/'+d.id,'corretor','DELETE')).status,404);assert.equal((await request(url+'/'+d.id,'gerente','DELETE')).status,200);assert.equal((await baixar('gerente')).status,404);
 const h=(await request('/contatos/'+contato.id,'gerente')).dados.dados.historico;
 for(const acao of ['anexado','consultado','excluído'])assert.ok(h.some(e=>e.texto?.includes(acao)));
 const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aXioAAAAASUVORK5CYII=','base64');assert.equal((await upload('gerente',png,q,'image/png')).status,201);
});
const imovelBase = { logradouro:'Rua de Teste', bairro:'Centro', cidade:'João Pessoa',estado:'PB',cep:'58010000', titulo: 'Casa de teste', tipo_imovel: 'casa', finalidade: 'venda', valor_venda: 250000 };

test('vitrine pública: publicação, filtros, preços ocultos e dados privados',async()=>{
 const i=await criar('gerente',{titulo:'Vitrine exclusiva QA',publicado_site:true,mostrar_valor_site:true,latitude:-7.1,longitude:-34.8,dados_complementares:{observacoes_internas:'SEGREDO',exibir_valor_venda:false}});
 const privado=await criar('gerente',{titulo:'Vitrine exclusiva QA',publicado_site:false});
 const r=await fetch(base+'/publico/imoveis?busca=Vitrine%20exclusiva%20QA');assert.equal(r.status,200);const j=await r.json();assert.equal(j.total,1);assert.equal(j.dados[0].id,i.id);assert.equal(j.dados[0].valor_venda,null);
 for(const c of ['dados_complementares','logradouro','numero','latitude','longitude','criado_por'])assert.equal(j.dados[0][c],undefined);
 assert.ok(j.dados[0].regiao);assert.ok(j.regioes.length);assert.ok(j.regioes.every(g=>!('latitude' in g)&&!('longitude' in g)));
 const regional=await (await fetch(base+'/publico/imoveis?regiao='+encodeURIComponent(j.dados[0].regiao.codigo)+'&busca=Vitrine%20exclusiva%20QA')).json();assert.equal(regional.total,1);
 const porCidade=await (await fetch(base+'/publico/imoveis?busca=Joao%20Pessoa&tipo=casa')).json();assert.ok(porCidade.dados.some(d=>d.id===i.id));
 assert.equal((await fetch(base+'/publico/imoveis/'+privado.id)).status,404);
 assert.equal((await fetch(base+'/publico/imoveis?page=-1')).status,400);
 assert.equal((await fetch(base+'/publico/imoveis?finalidade=invalido')).status,400);
 assert.equal((await (await fetch(base+'/publico/imoveis?busca=Vitrine%20exclusiva%20QA&finalidade=venda&max=999999')).json()).total,0);
 assert.equal((await fetch(base+'/publico/fotos/00000000-0000-0000-0000-000000000000.jpg')).status,404);
 await request('/imoveis/'+i.id,'gerente','PUT',{publicado_site:false});assert.equal((await fetch(base+'/publico/imoveis/'+i.id)).status,404);
});
test('busca unificada, limites do mapa e sigilo de localização', async () => {
  const dentro = await criar('gerente', { titulo:'Busca cartográfica', nome_condominio:'Boulevard Tambaú', numero_apartamento:'201', cidade:'João Pessoa', bairro:'Jardim Oceania', latitude:-7.10, longitude:-34.85, visivel_corretores:true });
  const fora = await criar('gerente', { titulo:'Busca cartográfica', latitude:-7.5, longitude:-35.5, visivel_corretores:true });
  const privado = await criar('gerente', { titulo:'Busca cartográfica', latitude:-7.10, longitude:-34.85 });
  const query='/imoveis?status=todos&busca=cartografica&south=-7.2&north=-7&west=-35&east=-34';
  const r=await request(query,'corretor');assert.equal(r.status,200);
  assert.deepEqual(r.dados.dados.map(i=>i.id),[dentro.id]);
  assert.ok(!r.dados.dados.some(i=>[fora.id,privado.id].includes(i.id)));
  for(const busca of ['Joao Pessoa venda','Boulevard Tambau 201']) {
    const res=await request('/imoveis?status=todos&busca='+encodeURIComponent(busca),'gerente');
    assert.ok(res.dados.dados.some(i=>i.id===dentro.id));
  }
  assert.equal((await request(query,'marketing')).status,400);
  for(const q of ['north=3','south=-91&north=0&west=0&east=1','south=2&north=1&west=0&east=1','south=x&north=0&west=0&east=1'])assert.equal((await request('/imoveis?'+q,'gerente')).status,400);
});

test('fechamento: transação, valor confirmado, concorrência, sigilo e novos ciclos', async () => {
  const i = await criar('corretor', { finalidade:'venda_aluguel', valor_aluguel:2000, publicado_site:true, publicar_portais:true, dados_complementares:{observacoes_internas:'Não copiar'} });
  const caminho = `/imoveis/${i.id}/fechamento`;
  const dados = { modalidade:'aluguel', data_evento:'2026-01-20', valor:1900, atualizado_em:i.atualizado_em };
  for (const perfil of ['corretor','marketing','financeiro']) assert.equal((await request(caminho,perfil,'POST',dados)).status,403);
  for (const invalido of [{valor:0},{valor:'1900'},{data_evento:'2026-02-30'},{data_evento:'2999-01-01'},{modalidade:'temporada'},{atualizado_em:'invalido'}]) assert.equal((await request(caminho,'gerente','POST',{...dados,...invalido})).status,400);
  assert.equal((await request(caminho,'gerente','POST',{...dados,atualizado_em:'2020-01-01T00:00:00Z'})).status,409);
  assert.equal((await request(`/imoveis/${i.id}`,'gerente','PUT',{status:'alugado'})).status,400);
  const r = await Promise.all([request(caminho,'gerente','POST',dados),request(caminho,'gerente','POST',dados)]);
  assert.deepEqual(r.map(x=>x.status).sort(),[201,409]);
  const eventos = (await pool.query('SELECT * FROM arquivo_eventos WHERE imovel_id=$1',[i.id])).rows;
  assert.equal(eventos.length,1); assert.equal(eventos[0].origem,'imobiliaria');
  assert.equal(eventos[0].dados.valor_aluguel,1900); assert.equal(eventos[0].dados.valor_venda,null);
  assert.equal(eventos[0].dados.dados_complementares.observacoes_internas,undefined);
  const ficha = (await request(`/imoveis/${i.id}`,'gerente')).dados.dados;
  assert.equal(ficha.status,'alugado'); assert.equal(Number(ficha.valor_aluguel),2000);
  assert.equal(ficha.publicado_site,false); assert.equal(ficha.publicar_portais,false); assert.equal(ficha.fechamentos.length,1);
  assert.equal((await request(`/imoveis/${i.id}`,'financeiro')).dados.dados.fechamentos.length,0);
  assert.equal((await request(`/imoveis/${i.id}`,'corretor')).dados.dados.fechamentos.length,1);
  const reaberto = await request(`/imoveis/${i.id}`,'gerente','PUT',{status:'disponivel'});
  assert.equal(reaberto.status,200);
  assert.equal((await request(caminho,'gerente','POST',{...dados,modalidade:'venda',valor:240000,atualizado_em:reaberto.dados.dados.atualizado_em})).status,201);
  assert.equal((await pool.query('SELECT count(*)::int n FROM arquivo_eventos WHERE imovel_id=$1',[i.id])).rows[0].n,2);
  assert.equal((await pool.query('SELECT dados FROM arquivo_eventos WHERE id=$1',[eventos[0].id])).rows[0].dados.valor_aluguel,1900);
});

test('ficha: campos da unidade, preferências e histórico persistem sem publicar externamente', async()=>{
  const i=await criar('corretor',{numero_apartamento:'1202',andar:12,valor_condominio:750});
  const alteracao={tem_placa:true,exclusividade_captacao:true,exclusividade_venda:false,publicar_portais:true,mostrar_valor_site:false};
  assert.equal((await request('/imoveis/'+i.id,'corretor','PUT',alteracao)).status,200);
  const ficha=(await request('/imoveis/'+i.id,'corretor')).dados.dados;
  assert.equal(ficha.andar,12);assert.equal(ficha.numero_apartamento,'1202');assert.equal(ficha.publicar_portais,true);
  assert.ok(ficha.historico.some(h=>h.campos.includes('tem_placa')));
  assert.equal((await request('/imoveis/'+i.id,'corretor','PUT',{andar:-1})).status,400);
  assert.equal((await request('/imoveis/'+i.id,'marketing','PUT',alteracao)).status,403);
  const outro=await criar('gerente',{visivel_corretores:true});
  assert.equal((await request('/imoveis/'+outro.id,'corretor','PUT',{publicar_portais:true})).status,403);
});

async function request(caminho, perfil, method = 'GET', body) {
  const resposta = await fetch(`${base}/api${caminho}`, { method, headers: { 'Content-Type': 'application/json', ...(perfil ? { Authorization: `Bearer ${tokens[perfil]}` } : {}) }, ...(body !== undefined ? { body: JSON.stringify(body) } : {}) });
  return { status: resposta.status, dados: resposta.status === 204 ? null : await resposta.json() };
}
async function criar(perfil = 'corretor', extra = {}) {
  const r = await request('/imoveis', perfil, 'POST', { ...imovelBase, ...extra });
  assert.equal(r.status, 201, JSON.stringify(r));
  return r.dados.dados;
}

test('contatos únicos em vários papéis, percentuais e edição de cônjuge',async()=>{
  const a=await request('/contatos','corretor','POST',{nome:'Contato A',conjuge_nome:'Cônjuge A'});
  const b=await request('/contatos','corretor','POST',{nome:'Contato B',tipo_pessoa:'juridica'});
  assert.equal(a.status,201);assert.equal(b.status,201);
  const idA=a.dados.dados.id,idB=b.dados.dados.id;
  const extras={proprietarios:[{id:idA,percentual:50},{id:idB,percentual:50}],captador_contato_id:idA,corretores:[idA,idB]};
  const i=await criar('corretor',{dados_complementares:extras});
  const ficha=(await request('/imoveis/'+i.id,'corretor')).dados.dados;
  assert.equal(ficha.proprietarios.length,2);assert.equal(ficha.responsaveis.corretor,'Contato A, Contato B');
  assert.equal(ficha.responsaveis.captador,'Contato A');
  const invalidos=[{proprietarios:[{id:idA,percentual:40}]},{corretores:[idA,idA]}];
  for(const dados_complementares of invalidos)assert.equal((await request('/imoveis/'+i.id,'corretor','PUT',{dados_complementares})).status,400);
  const privado=await request('/contatos','gerente','POST',{nome:'Contato privado'});
  assert.equal((await request('/imoveis/'+i.id,'corretor','PUT',{dados_complementares:{corretores:[privado.dados.dados.id]}})).status,400);
  assert.equal((await request('/contatos/'+privado.dados.dados.id,'corretor','PUT',{nome:'Não autorizado'})).status,404);
  assert.equal((await request('/contatos/'+idA,'corretor','PUT',{nome:'Contato A revisado',conjuge_nome:'Novo cônjuge'})).status,200);
  assert.equal((await request('/opcoes-cadastro','corretor')).dados.contatos.find(c=>c.id===idA).conjuge_nome,'Novo cônjuge');
  const alterado=await request('/imoveis/'+i.id,'corretor','PUT',{dados_complementares:{proprietarios:[{id:idB,percentual:100}],corretores:[],captador_contato_id:null}});
  assert.equal(alterado.status,200);
  const r=(await request('/imoveis/'+i.id,'corretor')).dados.dados;
  assert.equal(r.proprietarios.length,1);assert.equal(r.proprietarios[0].id,idB);assert.equal(r.responsaveis.corretor,null);
});

test('fotos: título, reordenação, exclusão em lote e acesso',async()=>{
  const i=await criar('corretor',{fotos:['https://example.com/1.jpg','https://example.com/2.jpg','https://example.com/3.jpg']});
  const fotos=(await request('/imoveis/'+i.id,'corretor')).dados.dados.fotos;
  const url=`/imoveis/${i.id}/fotos`;
  assert.equal((await request(url+'/'+fotos[0].id,'financeiro','PUT',{titulo:'Não pode'})).status,403);
  assert.equal((await request(url+'/'+fotos[0].id,'corretor','PUT',{titulo:'Sala de estar'})).status,200);
  assert.equal((await request(url+'/ordem','corretor','PUT',{ids:[fotos[2].id,fotos[0].id,fotos[1].id]})).status,200);
  assert.equal((await request('/imoveis/'+i.id,'corretor')).dados.dados.fotos[1].titulo,'Sala de estar');
  const outro=await criar('gerente',{fotos:['https://example.com/outra.jpg']});
  const outra=(await request('/imoveis/'+outro.id,'gerente')).dados.dados.fotos[0];
  assert.equal((await request(url+'/remover','corretor','POST',{ids:[fotos[0].id,outra.id]})).status,409);
  assert.equal((await request(url+'/remover','corretor','POST',{ids:[fotos[2].id,fotos[0].id]})).status,200);
  const restantes=(await request('/imoveis/'+i.id,'corretor')).dados.dados.fotos;
  assert.equal(restantes.length,1);assert.equal(restantes[0].ordem,0);assert.equal(restantes[0].is_capa,true);
  assert.equal((await request(url+'/remover','marketing','POST',{ids:[fotos[1].id]})).status,200);
  assert.equal((await request('/imoveis/'+i.id,'corretor')).dados.dados.fotos.length,0);
});

test('comissão opcional e preço realizado têm prioridade na referência de m²',async()=>{
 const i=await criar('gerente',{area_util:100,valor_venda:500000,cidade:'Cidade de referência isolada'});
 const url=`/imoveis/${i.id}/fechamento`;
 const d={modalidade:'venda',data_evento:'2026-01-10',valor:450000,atualizado_em:i.atualizado_em};
 assert.equal((await request(url,'gerente','POST',{...d,comissao:-1})).status,400);
 assert.equal((await request(url,'gerente','POST',{...d,comissao:22500})).status,201);
 const ficha=(await request('/imoveis/'+i.id,'gerente')).dados.dados;
 assert.equal(Number(ficha.valor_referencia_venda),450000);assert.equal(Number(ficha.fechamentos[0].comissao),22500);
 await request('/imoveis/'+i.id,'gerente','PUT',{status:'disponivel'});
 const outro=await criar('gerente',{area_util:100,cidade:i.cidade});
 const ref=(await request('/imoveis/'+outro.id,'gerente')).dados.dados;
 assert.equal(Number(ref.comparacoes.venda.cidade),4500);
});

before(async () => {
  await admin.query(`CREATE SCHEMA ${schema}`);
  assert.equal((await pool.query('SELECT current_schema() AS schema')).rows[0].schema, schema);
  await migrar(true);
  await migrar();
  const hash = await bcrypt.hash(senha, 10);
  for (const perfil of ['administrador', 'gerente', 'corretor', 'financeiro', 'marketing']) {
    const { rows } = await pool.query('INSERT INTO usuarios (nome, email, senha_hash, perfil) VALUES ($1, $2, $3, $4) RETURNING id', [perfil, `${perfil}@example.com`, hash, perfil]);
    usuarios[perfil] = rows[0].id;
  }
  server = app.listen(0, '127.0.0.1');
  await new Promise(resolve => server.once('listening', resolve));
  base = `http://127.0.0.1:${server.address().port}`;
  for (const perfil of Object.keys(usuarios)) {
    const r = await request('/login', null, 'POST', { email: ` ${perfil.toUpperCase()}@EXAMPLE.COM `, senha, ...aceiteLogin() });
    assert.equal(r.status, 200);
    tokens[perfil] = r.dados.token;
  }
});

after(async () => {
  mock.restoreAll();
  if (server) await new Promise(resolve => server.close(resolve));
  await pool.end();
  if (!/^crm_teste_[a-f0-9]{16}$/.test(schema)) throw new Error('Schema de teste inválido');
  await admin.query(`DROP SCHEMA IF EXISTS ${schema} CASCADE`);
  await admin.end();
  if (path.dirname(pastaFotosTeste) !== path.resolve(os.tmpdir()) || !path.basename(pastaFotosTeste).startsWith('crm-fotos-teste-')) throw new Error('Pasta de teste inválida');
  fs.rmSync(pastaFotosTeste, { recursive: true, force: true });
});

test('migração repetível e índice de e-mail sem distinção de caixa', async () => {
  assert.equal((await pool.query('SELECT count(*)::int AS n FROM schema_migrations')).rows[0].n, 18);
  await assert.rejects(pool.query("INSERT INTO usuarios (nome,email,senha_hash) VALUES ('Duplicado','CORRETOR@example.com','hash')"), { code: '23505' });
});

test('exige sessão, verifica expiração e estado atual do usuário', async () => {
  for (const [caminho, metodo, body] of [['/imoveis', 'GET'], ['/imoveis', 'POST', imovelBase], ['/usuarios', 'POST', {}]]) assert.equal((await request(caminho, null, metodo, body)).status, 401);
  tokens.expirado = jwt.sign({ id: usuarios.corretor }, process.env.JWT_SECRET, { expiresIn: -1 });
  assert.equal((await request('/me', 'expirado')).status, 401);
  await pool.query('UPDATE usuarios SET ativo = FALSE WHERE id = $1', [usuarios.corretor]);
  assert.equal((await request('/imoveis', 'corretor')).status, 401);
  await pool.query('UPDATE usuarios SET ativo = TRUE WHERE id = $1', [usuarios.corretor]);
  assert.equal((await request('/me', 'corretor')).status, 200);
  await pool.query("UPDATE usuarios SET perfil = 'financeiro' WHERE id = $1", [usuarios.corretor]);
  assert.equal((await request('/imoveis', 'corretor', 'POST', imovelBase)).status, 403);
  await pool.query("UPDATE usuarios SET perfil = 'corretor' WHERE id = $1", [usuarios.corretor]);
});

test('somente administrador cadastra usuários e valida dados', async () => {
  const dados = { nome: 'Novo usuário', email: 'novo@example.com', senha, perfil: 'gerente' };
  for (const perfil of ['gerente', 'corretor', 'financeiro']) assert.equal((await request('/usuarios', perfil, 'POST', dados)).status, 403);
  const novo = await request('/usuarios', 'administrador', 'POST', dados);
  assert.equal(novo.status, 201); assert.equal(novo.dados.dados.senha_hash, undefined);
  assert.equal((await request('/usuarios', 'administrador', 'POST', { ...dados, email: 'NOVO@example.com' })).status, 409);
  assert.equal((await request('/usuarios', 'administrador', 'POST', { ...dados, perfil: 'root' })).status, 400);
  assert.equal((await request('/login', null, 'POST', { email: 'novo@example.com', senha: 'incorreta', ...aceiteLogin() })).status, 401);
});

test('login sem checkbox autentica e não fabrica aceite jurídico', async () => {
  const credenciais = { email: 'corretor@example.com', senha };
  for (const aceite of [{}, { aceite_legal: false }, { aceite_legal: 'true' }, { aceite_legal: true, versao_legal: 'antiga' }]) {
    const r = await request('/login', null, 'POST', { ...credenciais, ...aceite });
    assert.equal(r.status, 200); assert.ok(r.dados.token);
  }
  const r = await request('/login', null, 'POST', { ...credenciais, ...aceiteLogin() });
  assert.equal(r.status, 200); assert.equal(jwt.verify(r.dados.token, process.env.JWT_SECRET).id, usuarios.corretor);
  const historico = await pool.query('SELECT * FROM usuario_aceites WHERE usuario_id=$1', [usuarios.corretor]);
  assert.equal(historico.rows.length, 0);
  const url = process.env.LOGIN_TERMOS_URL;
  try {
    delete process.env.LOGIN_TERMOS_URL;
    assert.equal((await request('/login', null, 'POST', { ...credenciais, ...aceiteLogin() })).status, 200);
    assert.equal((await pool.query('SELECT count(*)::int AS n FROM usuario_aceites WHERE usuario_id=$1', [usuarios.corretor])).rows[0].n, 0);
  } finally { process.env.LOGIN_TERMOS_URL = url; }
});

test('recuperação por e-mail: uso único, expiração, falha de envio e revogação de sessões', async () => {
  const email = require('../../src/services/email');
  const enviados = [];
  const config = mock.method(email, 'configurado', () => false);
  const envio = mock.method(email, 'enviarRecuperacao', async (destinatario, token) => { enviados.push({ destinatario, token }); });
  try {
    assert.equal((await request('/esqueci-senha', null, 'POST', { email: 'gerente@example.com' })).status, 503);
    config.mock.mockImplementation(() => true);
    const inexistente = await request('/esqueci-senha', null, 'POST', { email: 'inexistente@example.com' });
    const existente = await request('/esqueci-senha', null, 'POST', { email: 'gerente@example.com' });
    assert.deepEqual(existente, inexistente); assert.equal(enviados.length, 1);
    const token = enviados[0].token;
    assert.equal(enviados[0].destinatario, 'gerente@example.com');
    const registro = (await pool.query('SELECT token_hash FROM usuario_recuperacoes WHERE usuario_id=$1', [usuarios.gerente])).rows[0];
    assert.notEqual(registro.token_hash, token);
    assert.equal(registro.token_hash, createHash('sha256').update(token).digest('hex'));
    assert.equal((await request('/redefinir-senha', null, 'POST', { token, senha: 'curta' })).status, 400);
    const novaSenha = 'Nova-senha-teste-123';
    const tentativas = await Promise.all([1, 2].map(() => request('/redefinir-senha', null, 'POST', { token, senha: novaSenha })));
    assert.deepEqual(tentativas.map(r => r.status).sort(), [200, 400]);
    assert.equal((await request('/me', 'gerente')).status, 401);
    assert.equal((await request('/login', null, 'POST', { email: 'gerente@example.com', senha, ...aceiteLogin() })).status, 401);
    const loginNovo = await request('/login', null, 'POST', { email: 'gerente@example.com', senha: novaSenha, ...aceiteLogin() });
    assert.equal(loginNovo.status, 200); tokens.gerente = loginNovo.dados.token;
    assert.equal((await request('/me', 'gerente')).status, 200);
    await request('/esqueci-senha', null, 'POST', { email: 'gerente@example.com' });
    await pool.query("UPDATE usuario_recuperacoes SET expira_em=now()-interval '1 second' WHERE usuario_id=$1", [usuarios.gerente]);
    assert.equal((await request('/redefinir-senha', null, 'POST', { token: enviados[1].token, senha: novaSenha })).status, 400);
    envio.mock.mockImplementation(async () => { throw new Error('Falha SMTP simulada'); });
    assert.equal((await request('/esqueci-senha', null, 'POST', { email: 'gerente@example.com' })).status, 200);
    assert.equal((await pool.query('SELECT count(*)::int AS n FROM usuario_recuperacoes WHERE usuario_id=$1', [usuarios.gerente])).rows[0].n, 0);
  } finally { config.mock.restore(); envio.mock.restore(); }
});

test('cadastro, tipos importados, campos vazios, finalidade e atualização parcial', async () => {
  const imovel = await criar('corretor', { tipo_imovel: 'Apartamento Duplex', quartos: '', area_total: '', area_util: '45.50', fotos: ['https://example.com/capa.jpg'] });
  assert.equal(imovel.quartos, 0); assert.equal(imovel.area_total, null); assert.equal(imovel.criado_por, usuarios.corretor);
  assert.equal((await request(`/imoveis/${imovel.id}`, 'financeiro')).dados.dados.fotos.length, 1);
  assert.equal((await request(`/imoveis/${imovel.id}`, 'corretor', 'PUT', { descricao: 'Atualização', area_util: '' })).status, 200);
  assert.equal((await request(`/imoveis/${imovel.id}`, 'corretor', 'PUT', { finalidade: 'venda_aluguel' })).status, 400);
  assert.equal((await request(`/imoveis/${imovel.id}`, 'corretor', 'PUT', { finalidade: 'venda_aluguel', valor_aluguel: 1500 })).status, 200);
  assert.equal((await request(`/imoveis/${imovel.id}`, 'corretor', 'PUT', { valor_venda: -1 })).status, 400);
  assert.equal((await request(`/imoveis/${imovel.id}`, 'corretor', 'PUT', { criado_por: usuarios.gerente })).status, 400);
  assert.equal((await request('/imoveis/id-invalido', 'administrador')).status, 400);
  assert.equal((await request('/imoveis', 'corretor', 'POST', { ...imovelBase, finalidade: 'venda_aluguel' })).status, 400);
  await pool.query('UPDATE imoveis SET valor_venda = NULL WHERE id = $1', [imovel.id]);
  assert.equal((await request(`/imoveis/${imovel.id}`, 'corretor', 'PUT', { descricao: 'Preservar legado sem preço' })).status, 200);
});

test('financeiro consulta; corretores não excluem; gestores criam/editam/excluem', async () => {
  const imovel = await criar();
  assert.equal((await request('/imoveis', 'financeiro')).status, 200);
  assert.equal((await request('/imoveis', 'financeiro', 'POST', imovelBase)).status, 403);
  assert.equal((await request(`/imoveis/${imovel.id}`, 'financeiro', 'PUT', { titulo: 'Alterado' })).status, 403);
  for (const perfil of ['financeiro', 'corretor']) assert.equal((await request(`/imoveis/${imovel.id}`, perfil, 'DELETE')).status, 403);
  assert.equal((await request(`/imoveis/${imovel.id}/solicitacoes-exclusao`, 'financeiro', 'POST', {})).status, 403);
  for (const perfil of ['administrador', 'gerente']) {
    const criado = await criar(perfil);
    assert.equal((await request(`/imoveis/${criado.id}`, perfil, 'PUT', { titulo: 'Alterado' })).status, 200);
    assert.equal((await request(`/imoveis/${criado.id}`, perfil, 'DELETE')).status, 204);
  }
});

test('filtros, dupla finalidade, ordem estável, totais e paginação limitada', async () => {
  const dupla = await criar('corretor', { titulo: 'Exclusivo dupla', finalidade: 'venda_aluguel', valor_aluguel: 1200, cidade: 'Cidade teste' });
  await criar('corretor', { status: 'vendido', titulo: 'Exclusivo vendido' });
  const disponiveis = await request('/imoveis?limit=1', 'financeiro');
  assert.equal(disponiveis.dados.dados.length, 1); assert.ok(disponiveis.dados.total > 1);
  assert.ok(disponiveis.dados.dados.every(i => i.status === 'disponivel'));
  const aluguel = await request('/imoveis?finalidade=aluguel&cidade=Cidade%20teste', 'financeiro');
  assert.ok(aluguel.dados.dados.some(i => i.id === dupla.id));
  const vendido = await request('/imoveis?status=vendido&busca=Exclusivo', 'financeiro');
  assert.equal(vendido.dados.total, 1);
  for (const query of ['page=0', 'limit=101', 'limit=-2', 'page=abc', 'page[]=1', 'status=outro', 'cidade[x]=y']) assert.equal((await request(`/imoveis?${query}`, 'financeiro')).status, 400, query);
  const vazia = await request('/imoveis?page=999', 'financeiro');
  assert.deepEqual(vazia.dados.dados, []); assert.ok(vazia.dados.total > 0);
  const legado = await criar('corretor', { titulo: 'Inativo legado' });
  await pool.query('UPDATE imoveis SET ativo = FALSE WHERE id = $1', [legado.id]);
  assert.equal((await request('/imoveis?busca=Inativo%20legado', 'financeiro')).dados.total, 0);
  assert.equal((await request('/imoveis?busca=Inativo%20legado&status=inativo', 'financeiro')).dados.total, 1);
  assert.equal((await request(`/imoveis/${legado.id}`, 'corretor', 'PUT', { status: 'disponivel' })).status, 200);
  assert.equal((await request('/imoveis?busca=Inativo%20legado', 'financeiro')).dados.total, 1);
});

test('corretor solicita; gerente nega ou aprova; histórico sobrevive à exclusão', async () => {
  const imovel = await criar('corretor', { fotos: ['https://example.com/teste.jpg'] });
  let r = await request(`/imoveis/${imovel.id}/solicitacoes-exclusao`, 'corretor', 'POST', { motivo: 'Cadastro duplicado' });
  assert.equal(r.status, 201); const primeira = r.dados.dados.id;
  assert.equal((await request(`/imoveis/${imovel.id}`, 'financeiro')).status, 200);
  assert.equal((await request(`/imoveis/${imovel.id}/solicitacoes-exclusao`, 'corretor', 'POST', {})).status, 409);
  assert.equal((await request(`/solicitacoes-exclusao/${primeira}/revisao`, 'corretor', 'POST', { decisao: 'aprovar' })).status, 403);
  assert.equal((await request(`/solicitacoes-exclusao/${primeira}/revisao`, 'gerente', 'POST', { decisao: 'negar' })).status, 200);
  assert.equal((await request(`/imoveis/${imovel.id}`, 'financeiro')).status, 200);
  r = await request(`/imoveis/${imovel.id}/solicitacoes-exclusao`, 'corretor', 'POST', {});
  const segunda = r.dados.dados.id;
  const respostas = await Promise.all(['gerente', 'administrador'].map(p => request(`/solicitacoes-exclusao/${segunda}/revisao`, p, 'POST', { decisao: 'aprovar' })));
  assert.deepEqual(respostas.map(r => r.status).sort(), [200, 409]);
  assert.equal((await request(`/imoveis/${imovel.id}`, 'financeiro')).status, 404);
  assert.equal((await pool.query('SELECT count(*)::int AS n FROM imovel_fotos WHERE imovel_id = $1', [imovel.id])).rows[0].n, 0);
  const historico = (await request('/solicitacoes-exclusao?status=aprovada', 'corretor')).dados.dados.find(s => s.id === segunda);
  assert.equal(historico.imovel_id, null); assert.equal(historico.titulo_imovel, imovel.titulo); assert.ok(historico.revisor);
});

test('exclusão direta resolve pedido pendente e impede segunda decisão', async () => {
  const imovel = await criar();
  const pedido = await request(`/imoveis/${imovel.id}/solicitacoes-exclusao`, 'corretor', 'POST', {});
  assert.equal((await request(`/imoveis/${imovel.id}`, 'gerente', 'DELETE')).status, 204);
  assert.equal((await request(`/solicitacoes-exclusao/${pedido.dados.dados.id}/revisao`, 'administrador', 'POST', { decisao: 'negar' })).status, 409);
});

test('rollback de cadastro com fotos e tratamento de falha de conexão', async () => {
  await pool.query("ALTER TABLE imovel_fotos ADD CONSTRAINT teste_foto CHECK (url <> 'https://example.com/falha.jpg')");
  const antes = (await pool.query('SELECT count(*)::int AS n FROM imoveis')).rows[0].n;
  assert.equal((await request('/imoveis', 'corretor', 'POST', { ...imovelBase, fotos: ['https://example.com/ok.jpg', 'https://example.com/falha.jpg'] })).status, 500);
  assert.equal((await pool.query('SELECT count(*)::int AS n FROM imoveis')).rows[0].n, antes);
  const conectado = mock.method(pool, 'connect', () => Promise.reject(new Error('Conexão de teste indisponível')));
  // Chama diretamente o controller: simula falha após autenticação.
  const { criarImovel } = require('../../src/controllers/imovelController');
  let erro;
  await criarImovel({ body: imovelBase, usuario: { id: usuarios.corretor } }, {}, e => { erro = e; });
  assert.equal(erro.message, 'Conexão de teste indisponível');
  conectado.mock.restore();
});

test('importação preserva galeria omitida e não perde fotos ao falhar', async () => {
  const client = await pool.connect();
  const dados = { ...imovelBase, imobzi_id: 'teste-importacao', codigo_referencia: 'IMPORT-TESTE' };
  try {
    await client.query('BEGIN');
    const id = await gravarImovel(client, dados, { photos: { photos: [{ db_id: '1', url: 'https://example.com/original.jpg' }] } });
    await client.query('COMMIT');
    await client.query('BEGIN');
    await gravarImovel(client, dados, {});
    await client.query('COMMIT');
    assert.equal((await client.query('SELECT count(*)::int AS n FROM imovel_fotos WHERE imovel_id = $1', [id])).rows[0].n, 1);
    await client.query('BEGIN');
    await assert.rejects(gravarImovel(client, dados, { photos: { photos: [{ url: 'https://example.com/falha.jpg' }] } }));
    await client.query('ROLLBACK');
    assert.equal((await client.query('SELECT url FROM imovel_fotos WHERE imovel_id = $1', [id])).rows[0].url, 'https://example.com/original.jpg');
  } finally { client.release(); }
});

test('catálogo autenticado, categorias distintas e cadastro persistido', async () => {
  assert.equal((await request('/caracteristicas')).status, 401);
  const catalogo = await request('/caracteristicas', 'financeiro');
  assert.equal(catalogo.status, 200);
  assert.equal(catalogo.dados.dados.length, 85);
  assert.equal(catalogo.dados.dados.find(c => c.codigo === 'churrasqueira_privativa').categoria, 'imovel');
  assert.equal(catalogo.dados.dados.find(c => c.codigo === 'churrasqueira_condominio').categoria, 'condominio');
  const selecionadas = ['cozinha', 'suite_master', 'churrasqueira_privativa', 'churrasqueira_condominio', 'portaria_24h_condominio'];
  const imovel = await criar('corretor', { tipo_imovel: 'Casa de Condomínio', em_condominio: true, nome_condominio: 'Condomínio de teste', caracteristicas: selecionadas });
  const salvo = (await request(`/imoveis/${imovel.id}`, 'financeiro')).dados.dados;
  assert.equal(salvo.em_condominio, true);
  assert.equal(salvo.nome_condominio, 'Condomínio de teste');
  assert.deepEqual(salvo.caracteristicas.sort(), selecionadas.sort());
  assert.equal(salvo.caracteristicas_detalhes.length, selecionadas.length);
  assert.equal((await request(`/imoveis/${imovel.id}`, 'financeiro', 'PUT', { caracteristicas: [] })).status, 403);
});

test('mudança de contexto não apaga características nem atualiza parcialmente', async () => {
  const selecionadas = ['suite_master', 'sauna_condominio', 'quadra_futebol_privativa'];
  const imovel = await criar('gerente', { tipo_imovel: 'Casa de Condomínio', em_condominio: true, caracteristicas: selecionadas });
  assert.equal((await request(`/imoveis/${imovel.id}`, 'gerente', 'PUT', { tipo_imovel: 'casa', titulo: 'Não deve mudar' })).status, 400);
  assert.equal((await request(`/imoveis/${imovel.id}`, 'gerente', 'PUT', { tipo_imovel: 'terreno' })).status, 400);
  let salvo = (await request(`/imoveis/${imovel.id}`, 'gerente')).dados.dados;
  assert.equal(salvo.em_condominio, true); assert.equal(salvo.titulo, imovel.titulo); assert.equal(salvo.tipo_imovel, 'Casa de Condomínio');
  assert.deepEqual(salvo.caracteristicas.sort(), selecionadas.sort());
  assert.equal((await request(`/imoveis/${imovel.id}`, 'gerente', 'PUT', { descricao: 'Edição independente' })).status, 200);
  assert.equal((await request(`/imoveis/${imovel.id}`, 'gerente', 'PUT', { em_condominio: false, tipo_imovel: 'terreno', caracteristicas: ['quadra_futebol_privativa'] })).status, 200);
  salvo = (await request(`/imoveis/${imovel.id}`, 'gerente')).dados.dados;
  assert.equal(salvo.em_condominio, false); assert.deepEqual(salvo.caracteristicas, ['quadra_futebol_privativa']);
  assert.equal((await request(`/imoveis/${imovel.id}`, 'gerente', 'PUT', { caracteristicas: [] })).status, 200);
  assert.deepEqual((await request(`/imoveis/${imovel.id}`, 'gerente')).dados.dados.caracteristicas, []);
});

test('não infere condomínio, não duplica atributos e rejeita códigos inválidos', async () => {
  const imovel = await criar('corretor', { nome_condominio: 'Nome importado', caracteristicas: ['quadra_poliesportiva_privativa'], mobiliado: true });
  assert.equal(imovel.em_condominio, null);
  assert.equal(imovel.mobiliado, true);
  for (const extra of [{ caracteristicas: ['inexistente'] }, { caracteristicas: ['cozinha', 'cozinha'] }, { caracteristicas: ['sauna_condominio'] }, { caracteristicas: ['mobiliado'] }, { caracteristicas: 'cozinha' }, { em_condominio: 'sim' }]) {
    assert.equal((await request('/imoveis', 'corretor', 'POST', { ...imovelBase, ...extra })).status, 400, JSON.stringify(extra));
  }
  const selecionadas = (await request(`/imoveis/${imovel.id}`, 'corretor')).dados.dados.caracteristicas;
  assert.deepEqual(selecionadas, ['quadra_poliesportiva_privativa']);
  await request(`/imoveis/${imovel.id}`, 'gerente', 'DELETE');
  assert.equal((await pool.query('SELECT count(*)::int AS total FROM imovel_caracteristicas WHERE imovel_id = $1', [imovel.id])).rows[0].total, 0);
});

test('característica desativada pode ser preservada, mas não selecionada em outro imóvel', async () => {
  const imovel = await criar('corretor', { caracteristicas: ['energia_solar'] });
  await pool.query("UPDATE caracteristicas SET ativo = FALSE WHERE codigo = 'energia_solar'");
  try {
    assert.equal((await request(`/imoveis/${imovel.id}`, 'corretor', 'PUT', { caracteristicas: ['energia_solar', 'cozinha'] })).status, 200);
    assert.equal((await request('/imoveis', 'corretor', 'POST', { ...imovelBase, caracteristicas: ['energia_solar'] })).status, 400);
  } finally { await pool.query("UPDATE caracteristicas SET ativo = TRUE WHERE codigo = 'energia_solar'"); }
});


test('sete combinações persistem e filtros individuais incluem todas as combinações', async () => {
  const finalidades = ['venda', 'aluguel', 'venda_aluguel', 'temporada', 'venda_temporada', 'aluguel_temporada', 'venda_aluguel_temporada'];
  for (const finalidade of finalidades) {
    const criado = await criar('corretor', { finalidade, cidade: 'Teste finalidades', valor_aluguel: 1500, valor_temporada: 275.50 });
    const salvo = (await request('/imoveis/' + criado.id, 'financeiro')).dados.dados;
    assert.equal(salvo.finalidade, finalidade);
    assert.equal(Number(salvo.valor_temporada), 275.50);
  }
  for (const finalidade of ['venda', 'aluguel', 'temporada']) {
    const resposta = await request('/imoveis?cidade=Teste%20finalidades&finalidade=' + finalidade + '&limit=2', 'financeiro');
    assert.equal(resposta.status, 200);
    assert.equal(resposta.dados.total, 4); assert.equal(resposta.dados.total_paginas, 2);
    assert.ok(resposta.dados.dados.every(i => i.finalidade.split('_').includes(finalidade)));
  }
  assert.equal((await request('/imoveis?cidade=Teste%20finalidades', 'financeiro')).dados.total, 7);
  assert.equal((await request('/imoveis?cidade=Teste%20finalidades&finalidade=venda_aluguel', 'financeiro')).dados.total, 1);
});

test('mudança para temporada é atômica, valida diária e preserva valores desmarcados', async () => {
  const criado = await criar();
  const url = '/imoveis/' + criado.id;
  assert.equal((await request(url, 'corretor', 'PUT', { finalidade: 'venda_temporada', titulo: 'Não salvar' })).status, 400);
  let salvo = (await request(url, 'corretor')).dados.dados;
  assert.equal(salvo.titulo, criado.titulo); assert.equal(salvo.finalidade, 'venda');
  assert.equal((await request(url, 'corretor', 'PUT', { finalidade: 'venda_temporada', valor_temporada: 350 })).status, 200);
  assert.equal((await request(url, 'corretor', 'PUT', { valor_temporada: null })).status, 400);
  assert.equal((await request(url, 'financeiro', 'PUT', { valor_temporada: 400 })).status, 403);
  assert.equal((await request(url, 'corretor', 'PUT', { finalidade: 'temporada' })).status, 200);
  salvo = (await request(url, 'corretor')).dados.dados;
  assert.equal(Number(salvo.valor_venda), 250000); assert.equal(Number(salvo.valor_temporada), 350);
  assert.equal((await request(url, 'corretor', 'PUT', { finalidade: 'venda' })).status, 200);
  assert.equal(Number((await request(url, 'corretor')).dados.dados.valor_temporada), 350);
  await assert.rejects(pool.query('UPDATE imoveis SET finalidade=$1 WHERE id=$2', ['temporada_venda', criado.id]), { code: '23514' });
});

test('importação sem mapeamento de temporada não sobrescreve cadastro nem galeria', async () => {
  const criado = await criar('gerente', { finalidade: 'venda_temporada', valor_temporada: 200, fotos: ['https://example.com/preservada.jpg'] });
  await pool.query('UPDATE imoveis SET imobzi_id=$1 WHERE id=$2', ['teste-temporada', criado.id]);
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await assert.rejects(gravarImovel(client, { ...imovelBase, codigo_referencia: 'TEMP-IMPORT', imobzi_id: 'teste-temporada', titulo: 'Não sobrescrever' }, { photos: { photos: [] } }), /temporada/);
    await client.query('ROLLBACK');
    const salvo = (await request('/imoveis/' + criado.id, 'gerente')).dados.dados;
    assert.equal(salvo.finalidade, 'venda_temporada'); assert.equal(Number(salvo.valor_temporada), 200);
    assert.equal(salvo.titulo, criado.titulo); assert.equal(salvo.fotos.length, 1);
  } finally { client.release(); }
});


test('galeria local: permissões, upload, capa, ordem, remoção e conflitos', async () => {
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aXioAAAAASUVORK5CYII=', 'base64');
  const imovel = await criar();
  async function enviar(perfil, body = png, tipo = 'image/png') {
    return fetch(base + '/api/imoveis/' + imovel.id + '/fotos', { method: 'POST', headers: { 'Content-Type': tipo, ...(perfil ? { Authorization: 'Bearer ' + tokens[perfil] } : {}) }, body });
  }
  assert.equal((await enviar(null)).status, 401);
  assert.equal((await enviar('financeiro')).status, 403);
  assert.equal((await enviar('corretor', Buffer.from('não é imagem'))).status, 400);
  const primeira = await enviar('corretor'); assert.equal(primeira.status, 201);
  let fotos = (await primeira.json()).dados;
  const url = fotos[0].url;
  assert.equal(fotos[0].is_capa, true);
  assert.ok(fs.existsSync(path.join(pastaFotosTeste, url.split('/').pop())));
  assert.equal((await fetch(base + url)).status, 401);
  const leitura = await fetch(base + url, { headers: { Authorization: 'Bearer ' + tokens.corretor } });
  assert.equal(leitura.status, 200); assert.equal(leitura.headers.get('content-type'), 'image/png');
  assert.deepEqual(Buffer.from(await leitura.arrayBuffer()), png);
  const segunda = await enviar('gerente'); assert.equal(segunda.status, 201); fotos = (await segunda.json()).dados;
  const ids = fotos.map(f => f.id).reverse();
  let r = await request('/imoveis/' + imovel.id + '/fotos/ordem', 'corretor', 'PUT', { ids });
  assert.equal(r.status, 200); assert.equal(r.dados.dados[0].id, ids[0]); assert.equal(r.dados.dados[0].is_capa, true);
  assert.equal((await request('/imoveis/' + imovel.id + '/fotos/ordem', 'corretor', 'PUT', { ids: [ids[0], ids[0]] })).status, 400);
  assert.equal((await request('/imoveis/' + imovel.id + '/fotos/ordem', 'corretor', 'PUT', { ids: [ids[0]] })).status, 409);
  const outro = await criar('gerente');
  assert.equal((await request('/imoveis/' + outro.id + '/fotos/ordem', 'corretor', 'PUT', { ids: [] })).status, 403);
  r = await request('/imoveis/' + imovel.id + '/fotos/' + fotos[0].id, 'corretor', 'DELETE');
  assert.equal(r.status, 200); assert.equal(r.dados.dados.length, 1); assert.equal(r.dados.dados[0].is_capa, true);
  assert.equal(fs.existsSync(path.join(pastaFotosTeste, url.split('/').pop())), false);
  assert.equal((await fetch(base + url, { headers: { Authorization: 'Bearer ' + tokens.corretor } })).status, 404);
  assert.equal((await request('/imoveis/' + outro.id + '/fotos/' + ids[0], 'gerente', 'DELETE')).status, 404);
});


test('visibilidade: lista, detalhe e pedidos respeitam proprietário e compartilhamento', async () => {
  const privado=await criar('gerente',{titulo:'Privado da gestão',publicado_site:true});
  assert.equal((await request('/imoveis/'+privado.id,'corretor')).status,404);
  assert.equal((await request('/imoveis/'+privado.id,'corretor','PUT',{titulo:'Não alterar'})).status,404);
  assert.equal((await request('/imoveis/'+privado.id+'/solicitacoes-exclusao','corretor','POST',{})).status,404);
  const lista=await request('/imoveis?busca=Privado%20da%20gest%C3%A3o','corretor');
  assert.equal(lista.dados.total,0);
  await request('/imoveis/'+privado.id,'gerente','PUT',{visivel_corretores:true});
  assert.equal((await request('/imoveis/'+privado.id,'corretor')).status,200);
  assert.equal((await request('/imoveis/'+privado.id,'corretor','PUT',{visivel_corretores:false})).status,403);
  const proprio=await criar();
  assert.equal((await request('/imoveis/'+proprio.id,'corretor')).status,200);
  assert.equal((await request('/imoveis/'+proprio.id,'corretor','PUT',{visivel_corretores:true})).status,200);
  await request('/imoveis/'+proprio.id,'administrador','PUT',{visivel_corretores:false});
  assert.equal((await request('/imoveis/'+proprio.id,'corretor')).dados.dados.visivel_corretores,false);
});

test('edições de terceiros aguardam aprovação; decisão única e recusa preserva cadastro', async () => {
  const imovel=await criar('gerente',{visivel_corretores:true});
  const pedido=await request('/imoveis/'+imovel.id,'corretor','PUT',{titulo:'Título proposto'});
  assert.equal(pedido.status,202); assert.equal(pedido.dados.pendente,true);
  const id=pedido.dados.solicitacao_id;
  assert.equal((await request('/imoveis/'+imovel.id,'gerente')).dados.dados.titulo,imovel.titulo);
  assert.equal((await request('/imoveis/'+imovel.id,'corretor','PUT',{titulo:'Duplicado'})).status,409);
  assert.equal((await request('/solicitacoes-edicao/'+id+'/revisao','corretor','POST',{decisao:'aprovar'})).status,403);
  assert.equal((await request('/solicitacoes-edicao/'+id+'/revisao','marketing','POST',{decisao:'aprovar'})).status,403);
  assert.equal((await request('/solicitacoes-edicao/'+id+'/revisao','gerente','POST',{decisao:'aprovar'})).status,200);
  assert.equal((await request('/imoveis/'+imovel.id,'gerente')).dados.dados.titulo,'Título proposto');
  assert.equal((await request('/solicitacoes-edicao/'+id+'/revisao','administrador','POST',{decisao:'negar'})).status,409);
  const novo=await request('/imoveis/'+imovel.id,'corretor','PUT',{valor_venda:333000});
  assert.equal((await request('/solicitacoes-edicao/'+novo.dados.solicitacao_id+'/revisao','administrador','POST',{decisao:'negar'})).status,200);
  assert.equal(Number((await request('/imoveis/'+imovel.id,'gerente')).dados.dados.valor_venda),250000);
  const lista=await request('/solicitacoes-edicao?status=todos','corretor');
  assert.ok(lista.dados.dados.every(s=>s.solicitado_por===usuarios.corretor));
  assert.ok(lista.dados.dados.some(s=>s.id===id&&s.revisado_por===usuarios.gerente));
});

test('aprovação detecta alterações concorrentes e permite resolver pedido de imóvel excluído', async () => {
  const imovel=await criar('gerente',{visivel_corretores:true});
  const pedido=await request('/imoveis/'+imovel.id,'corretor','PUT',{valor_venda:300000});
  await request('/imoveis/'+imovel.id,'gerente','PUT',{valor_venda:310000});
  assert.equal((await request('/solicitacoes-edicao/'+pedido.dados.solicitacao_id+'/revisao','gerente','POST',{decisao:'aprovar'})).status,409);
  assert.equal(Number((await request('/imoveis/'+imovel.id,'gerente')).dados.dados.valor_venda),310000);
  await request('/imoveis/'+imovel.id,'gerente','DELETE');
  assert.equal((await request('/solicitacoes-edicao/'+pedido.dados.solicitacao_id+'/revisao','gerente','POST',{decisao:'aprovar'})).status,409);
  assert.equal((await request('/solicitacoes-edicao/'+pedido.dados.solicitacao_id+'/revisao','gerente','POST',{decisao:'negar'})).status,200);
});

test('Marketing acessa somente campos de divulgação e fotos; arquivos privados não vazam', async () => {
  const imovel=await criar('gerente',{logradouro:'Endereço interno',numero:'123',latitude:-7,longitude:-34});
  const dados=(await request('/imoveis/'+imovel.id,'marketing')).dados.dados;
  for(const campo of ['logradouro','numero','latitude','longitude','criado_por','imobzi_id']) assert.equal(dados[campo],undefined);
  assert.equal((await request('/imoveis','marketing','POST',imovelBase)).status,403);
  assert.equal((await request('/imoveis/'+imovel.id,'marketing','PUT',{titulo:'Proibido'})).status,403);
  assert.equal((await request('/imoveis/'+imovel.id,'marketing','DELETE')).status,403);
  assert.equal((await request('/solicitacoes-edicao','marketing')).status,403);
  const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aXioAAAAASUVORK5CYII=','base64');
  const enviado=await fetch(base+'/api/imoveis/'+imovel.id+'/fotos',{method:'POST',headers:{Authorization:'Bearer '+tokens.marketing,'Content-Type':'image/png'},body:png});
  assert.equal(enviado.status,201);
  const foto=(await enviado.json()).dados[0];
  assert.equal((await fetch(base+foto.url,{headers:{Authorization:'Bearer '+tokens.corretor}})).status,404);
  assert.equal((await fetch(base+foto.url,{headers:{Authorization:'Bearer '+tokens.marketing}})).status,200);
  assert.equal((await request('/imoveis/'+imovel.id+'/fotos/'+foto.id,'marketing','DELETE')).status,200);
});

test('cadastro avançado preserva complementos, protege notas e gera metadescrição',async()=>{
 const contato=(await request('/contatos','corretor','POST',{nome:'Proprietário sigiloso',telefone:'83999999999'})).dados.dados;
 const i=await criar('corretor',{titulo:'',visivel_corretores:true,descricao:'<b>Apartamento</b> completo',dados_complementares:{aceita_permuta:true,uso:'residencial',cozinhas:1,salas:1,proprietario_id:contato.id,captador_id:usuarios.corretor,corretor_id:usuarios.gerente,observacoes_internas:'Nota privada'}});
 assert.equal(i.meta_descricao_site,'Apartamento completo');
 assert.equal((await request('/imoveis/'+i.id,'corretor','PUT',{dados_complementares:{esquina:true}})).status,200);
 const meu=(await request('/imoveis/'+i.id,'corretor')).dados.dados;assert.equal(meu.dados_complementares.observacoes_internas,'Nota privada');assert.equal(meu.dados_complementares.aceita_permuta,true);assert.equal(meu.responsaveis.captador,'corretor');assert.ok(meu.qualidade);
 const outro=await criar('gerente',{visivel_corretores:true,dados_complementares:{observacoes_internas:'Outra nota privada'}});
 const publico=(await request('/imoveis/'+outro.id,'corretor')).dados.dados;assert.equal(publico.dados_complementares.observacoes_internas,undefined);
 assert.equal((await request('/imoveis/'+outro.id,'corretor','PUT',{dados_complementares:{observacoes_internas:'Ataque'}})).status,403);
 assert.equal((await request('/imoveis/'+i.id,'corretor','PUT',{destaque:true})).status,400);
 assert.equal((await request('/imoveis','gerente','POST',{tipo_imovel:'casa',finalidade:'venda',valor_venda:100})).status,400);
});
test('feed externo permanece desativado ou protegido e não libera XML parcial',async()=>{
 const anterior=process.env.OLX_FEED_TOKEN;
 try{
  delete process.env.OLX_FEED_TOKEN;
  assert.equal((await fetch(base+'/integracoes/grupo-olx.xml')).status,404);
  process.env.OLX_FEED_TOKEN='a'.repeat(48);
  assert.equal((await fetch(base+'/integracoes/grupo-olx.xml?token=errado')).status,404);
  const r=await fetch(base+'/integracoes/grupo-olx.xml?token='+process.env.OLX_FEED_TOKEN);
  assert.equal(r.status,503);assert.ok(!(await r.text()).includes('ListingDataFeed'));
 }finally{if(anterior===undefined)delete process.env.OLX_FEED_TOKEN;else process.env.OLX_FEED_TOKEN=anterior;}
});
test('Arquivo aceita endereço reduzido, cria eventos independentes e mantém imóvel atual',async()=>{
 const i=await criar('corretor');const dados={tipo_imovel:'terreno',finalidade:'venda',bairro:'Centro',cidade:'João Pessoa',estado:'PB',area_total:100,valor_venda:100000};
 const entrada={dados,data_evento:'2016-06-20',origem:'externo',imovel_id:i.id};
 const a=await request('/arquivo','corretor','POST',entrada);assert.equal(a.status,201,JSON.stringify(a));
 const b=await request('/arquivo','corretor','POST',{...entrada,data_evento:'2026-06-20'});assert.equal(b.status,201);assert.notEqual(a.dados.dados.id,b.dados.dados.id);
 assert.equal((await request('/imoveis/'+i.id,'corretor')).dados.dados.status,'disponivel');
 assert.equal((await request('/arquivo','corretor','POST',{...entrada,data_evento:'2026-02-30'})).status,400);
 const c=await request('/arquivo','gerente','POST',entrada);assert.equal(c.status,201);assert.equal((await request('/arquivo/'+c.dados.dados.id,'corretor')).status,404);
 const historico=(await request('/arquivo?periodo=todos','corretor')).dados;
 assert.ok(historico.dados.some(e=>e.id===a.dados.dados.id));
 assert.ok(!historico.dados.some(e=>e.id===c.dados.dados.id));
 const recente=(await request('/arquivo','corretor')).dados;
 assert.ok(!recente.dados.some(e=>e.id===a.dados.dados.id));
 const anual=(await request('/arquivo?periodo=personalizado&data_inicio=2016-01-01&data_fim=2016-12-31&limit=1','corretor')).dados;
 assert.equal(anual.dados[0].id,a.dados.dados.id);assert.equal(anual.dados[0].cidade,'João Pessoa');assert.equal(anual.page,1);
 assert.equal((await request('/arquivo?periodo=personalizado&data_inicio=2026-02-30&data_fim=2026-12-31','corretor')).status,400);
 assert.equal((await request('/arquivo?periodo=todos&localizacao=com','corretor')).dados.total,0);
});
test('documentos PDF: anexar, consultar, baixar e remover respeita autorização',async()=>{
 const i=await criar('corretor');const pdf=Buffer.from('%PDF-1.4\n1 0 obj<</Type/Catalog>>endobj\n%%EOF');
 async function upload(id,perfil,conteudo){return fetch(base+'/api/imoveis/'+id+'/documentos?tipo=ficha_cadastral',{method:'POST',headers:{Authorization:'Bearer '+tokens[perfil],'Content-Type':'application/pdf','X-File-Name':encodeURIComponent('Ficha João.pdf')},body:conteudo});}
 const r=await upload(i.id,'corretor',pdf);assert.equal(r.status,201);const id=(await r.json()).dados.id;
 const ficha=(await request('/imoveis/'+i.id,'corretor')).dados.dados;assert.equal(ficha.documentos.length,1);assert.equal(ficha.qualidade_documental.percentual,33);
 const download=await fetch(base+'/api/documentos/'+id,{headers:{Authorization:'Bearer '+tokens.corretor}});assert.equal(download.status,200);assert.equal(download.headers.get('content-type'),'application/pdf');assert.ok(download.headers.get('content-disposition').includes('attachment'));assert.deepEqual(Buffer.from(await download.arrayBuffer()),pdf);
 assert.equal((await request('/documentos/'+id,'marketing')).status,404);assert.equal((await request('/documentos/'+id,'financeiro')).status,404);
 assert.equal((await upload(i.id,'corretor',Buffer.from('<html>erro</html>'))).status,400);
 const outro=await criar('gerente',{visivel_corretores:true});assert.equal((await upload(outro.id,'corretor',pdf)).status,404);
 assert.equal((await request('/documentos/'+id,'corretor','DELETE')).status,200);assert.equal((await request('/documentos/'+id,'corretor')).status,404);
});

test('pedido de campo complementar não expõe dados privados no snapshot e aprova sem apagá-los',async()=>{
 const i=await criar('gerente',{titulo:'',visivel_corretores:true,dados_complementares:{observacoes_internas:'Privado da gestão',aceita_permuta:false}});
 const pedido=await request('/imoveis/'+i.id,'corretor','PUT',{dados_complementares:{aceita_permuta:true}});assert.equal(pedido.status,202,JSON.stringify(pedido));
 const lista=(await request('/solicitacoes-edicao','corretor')).dados.dados;const salvo=lista.find(s=>s.id===pedido.dados.solicitacao_id);assert.deepEqual(salvo.base.dados_complementares,{aceita_permuta:false});assert.ok(!JSON.stringify(salvo).includes('Privado da gestão'));
 const r=await request('/solicitacoes-edicao/'+pedido.dados.solicitacao_id+'/revisao','gerente','POST',{decisao:'aprovar'});assert.equal(r.status,200,JSON.stringify(r));
 const final=(await request('/imoveis/'+i.id,'gerente')).dados.dados;assert.equal(final.dados_complementares.observacoes_internas,'Privado da gestão');assert.equal(final.dados_complementares.aceita_permuta,true);
});
test('atributos reagem ao uso comercial e alterações incompatíveis são atômicas',async()=>{
 const i=await criar('gerente',{tipo_imovel:'apartamento',em_condominio:true,dados_complementares:{uso:'comercial'},caracteristicas:['recepcao','auditorio']});
 assert.equal((await request('/imoveis/'+i.id,'gerente','PUT',{dados_complementares:{uso:'residencial'}})).status,400);
 assert.equal((await request('/imoveis/'+i.id,'gerente')).dados.dados.dados_complementares.uso,'comercial');
});

test('comparáveis por m² incluem a área do terreno e preservam modalidade e privacidade',async()=>{
 const a=await criar('gerente',{tipo_imovel:'terreno',cidade:'Cidade comparável',bairro:'Bairro único',dados_complementares:{area_terreno:300},valor_venda:300000,visivel_corretores:true});
 await criar('gerente',{tipo_imovel:'terreno',cidade:'Cidade comparável',bairro:'Bairro único',dados_complementares:{area_terreno:200},valor_venda:400000,visivel_corretores:true});
 await criar('gerente',{tipo_imovel:'terreno',cidade:'Cidade comparável',bairro:'Bairro único',dados_complementares:{area_terreno:100},valor_venda:900000,visivel_corretores:false});
 const ficha=(await request('/imoveis/'+a.id,'corretor')).dados.dados;assert.equal(Number(ficha.comparacoes.venda.bairro),2000);assert.equal(ficha.comparacoes.venda.amostra_bairro,1);assert.equal(ficha.comparacoes.aluguel.amostra_cidade,0);
});

test('download de contrato continua reservado a administrador e gerente',async()=>{
 const i=await criar('corretor');const pdf=Buffer.from('%PDF-1.4\n%%EOF');const r=await fetch(base+'/api/imoveis/'+i.id+'/documentos?tipo=contrato',{method:'POST',headers:{Authorization:'Bearer '+tokens.corretor,'Content-Type':'application/pdf'},body:pdf});assert.equal(r.status,201);const id=(await r.json()).dados.id;
 assert.equal((await request('/documentos/'+id,'corretor')).status,403);
 const gestor=await fetch(base+'/api/documentos/'+id,{headers:{Authorization:'Bearer '+tokens.gerente}});assert.equal(gestor.status,200);
});

test('Grupo OLX: conferência privada, seleção e download bloqueado sem requisitos',async()=>{
  const caminho='/integracoes/grupo-olx';
  assert.equal((await request(caminho)).status,401);
  for(const perfil of ['corretor','marketing','financeiro'])assert.equal((await request(caminho,perfil)).status,403);
  const i=await criar('gerente',{publicar_portais:true,titulo:'Imóvel para conferir no portal',dados_complementares:{observacoes_internas:'SEGREDO_OLX_TESTE'}});
  const r=await request(caminho,'gerente');assert.equal(r.status,200);assert.equal(r.dados.dados.xml,undefined);
  const selecionado=r.dados.dados.imoveis.find(x=>x.id===i.id);assert.ok(selecionado);assert.ok(selecionado.erros.some(e=>e.includes('cinco fotos')));
  assert.ok(!JSON.stringify(r.dados).includes('SEGREDO_OLX_TESTE'));
  assert.equal((await request(caminho+'?exportar=1','administrador')).status,422);
  await request('/imoveis/'+i.id,'gerente','PUT',{publicar_portais:false});
  assert.ok(!(await request(caminho,'gerente')).dados.dados.imoveis.some(x=>x.id===i.id));
  const preferencias=(await pool.query('SELECT id FROM imoveis WHERE publicar_portais')).rows.map(x=>x.id);
  const configAnterior={nome:process.env.OLX_CONTATO_NOME,email:process.env.OLX_CONTATO_EMAIL};
  try {
    await pool.query('UPDATE imoveis SET publicar_portais=FALSE WHERE publicar_portais');
    process.env.OLX_CONTATO_NOME='Contato público de teste';process.env.OLX_CONTATO_EMAIL='publico@teste.example';
    const pronto=await criar('gerente',{publicar_portais:true,numero:'100',area_util:80,banheiros:2,quartos:2,finalidade:'venda_aluguel',valor_aluguel:2000,descricao:'Imóvel com espaços amplos, iluminados, e boa localização para morar.',fotos:Array.from({length:5},(_,n)=>`https://fotos.example.com/olx-${n}.jpg`)});
    const arquivo=await request(caminho+'?exportar=1','gerente');assert.equal(arquivo.status,200);assert.equal(arquivo.dados.dados.exportavel,true);
    assert.match(arquivo.dados.dados.xml,/<TransactionType>Sale\/Rent<\/TransactionType>/);
    assert.ok(arquivo.dados.dados.xml.includes(pronto.codigo_referencia));assert.ok(!arquivo.dados.dados.xml.includes('SEGREDO_OLX_TESTE'));
  } finally {
    for(const [chave,valor] of [['OLX_CONTATO_NOME',configAnterior.nome],['OLX_CONTATO_EMAIL',configAnterior.email]])if(valor===undefined)delete process.env[chave];else process.env[chave]=valor;
    await pool.query('UPDATE imoveis SET publicar_portais=FALSE WHERE publicar_portais');
    if(preferencias.length)await pool.query('UPDATE imoveis SET publicar_portais=TRUE WHERE id=ANY($1::uuid[])',[preferencias]);
  }

});

test('contatos: duplicidade normalizada, concorrência, edição parcial e dados antigos preservados',async()=>{
 const c=(await request('/contatos','gerente','POST',{nome:'Identidade Única',telefone:'(83) 98888-1122',email:'unico@exemplo.test',cpf:'123.456.789-01',rg:'12.345-X',papeis:['lead']})).dados.dados;
 for(const extra of [{telefone:'+55 83 98888 1122'},{email:' UNICO@EXEMPLO.TEST '},{cpf:'12345678901'},{rg:'12345X'}])assert.equal((await request('/contatos','corretor','POST',{nome:'Tentativa repetida',...extra})).status,409);
 const simultaneos=await Promise.all([1,2].map(n=>request('/contatos','gerente','POST',{nome:'Concorrente '+n,email:'concorrencia@exemplo.test'})));
 assert.deepEqual(simultaneos.map(r=>r.status).sort(),[201,409]);
 assert.equal((await request('/contatos/'+c.id,'gerente','PUT',{nome:'Nome revisado'})).status,200);
 const detalhe=(await request('/contatos/'+c.id,'gerente')).dados.dados;assert.equal(detalhe.telefone,c.telefone);assert.equal(detalhe.cpf,c.cpf);assert.ok(detalhe.historico.length>=2);
 assert.equal((await request('/contatos/'+c.id,'corretor')).status,404);assert.equal((await request('/contatos','marketing')).status,403);
 assert.ok(!(await request('/contatos?tipo=lead&busca=Nome','gerente')).dados.dados.some(x=>x.id===c.id));
 await pool.query("UPDATE contatos SET papeis=ARRAY['lead'] WHERE id=$1",[c.id]);
 assert.ok((await request('/contatos?tipo=lead&busca=Nome','gerente')).dados.dados.some(x=>x.id===c.id));
 assert.ok((await request('/contatos?tipo=recentes','gerente')).dados.dados.some(x=>x.id===c.id));
 assert.equal((await request('/contatos/'+c.id+'/historico','gerente','POST',{texto:'Ligação de acompanhamento'})).status,201);
 const im=await criar('gerente',{titulo:'Imóvel do inquilino'});
 assert.equal((await request('/contatos/'+c.id+'/vinculos','gerente','POST',{imovel_id:im.id,papel:'inquilino'})).status,200);
 assert.ok((await request('/contatos?tipo=inquilino','gerente')).dados.dados.some(x=>x.id===c.id));
 const ficha=(await request('/contatos/'+c.id,'gerente')).dados.dados;assert.ok(ficha.imoveis.some(x=>x.id===im.id&&x.papeis.includes('inquilino')));assert.ok(ficha.historico.some(x=>x.texto==='Ligação de acompanhamento'));
 assert.equal((await request('/contatos/'+c.id+'/vinculos','gerente','POST',{imovel_id:im.id,papel:'inquilino',remover:true})).status,200);
 assert.ok(!(await request('/contatos/'+c.id,'gerente')).dados.dados.imoveis.some(x=>x.id===im.id));
});
test('Arquivo: snapshot bloqueado e reabertura preserva o histórico',async()=>{
 const entrada={dados:{...imovelBase,titulo:'Registro histórico preservado',numero:'42',area_util:70,caracteristicas:['cozinha']},data_evento:'2025-01-10',origem:'externo'};
 const a=(await request('/arquivo','gerente','POST',entrada)).dados.dados;
 assert.equal((await request('/arquivo/'+a.id,'gerente','PUT',entrada)).status,409);
 assert.equal((await request('/arquivo/'+a.id+'/reabrir','corretor','POST',{dados:entrada.dados})).status,404);
 const reaberto=await request('/arquivo/'+a.id+'/reabrir','gerente','POST',{dados:{...entrada.dados,titulo:'Novo cadastro editável'}});assert.equal(reaberto.status,200,JSON.stringify(reaberto));
 const ficha=(await request('/imoveis/'+reaberto.dados.dados.id,'gerente')).dados.dados;assert.equal(ficha.status,'disponivel');assert.equal(ficha.publicar_portais,false);
 const original=(await request('/arquivo/'+a.id,'gerente')).dados.dados;assert.equal(original.dados.titulo,entrada.dados.titulo);assert.equal(original.reaberto_imovel_id,ficha.id);assert.equal(original.dados.caracteristicas_detalhes[0].nome,'Cozinha');
 assert.equal((await request('/arquivo/'+a.id+'/reabrir','gerente','POST',{dados:entrada.dados})).status,409);
 assert.equal((await request('/arquivo/'+a.id+'/reabrir','gerente','POST',{})).dados.dados.id,ficha.id);
 await assert.rejects(pool.query("UPDATE arquivo_eventos SET dados='{}' WHERE id=$1",[a.id]),e=>e.code==='23514');
 assert.equal((await request('/imoveis/'+ficha.id,'gerente','PUT',{titulo:'Título editado normalmente'})).status,200);
 assert.equal((await request('/arquivo/'+a.id,'gerente')).dados.dados.dados.titulo,entrada.dados.titulo);
 assert.equal((await request('/imoveis/'+ficha.id,'gerente','PUT',{titulo:'x'.repeat(101)})).status,400);
});



test('contatos completos: telefones, privacidade, bancos e vínculos recíprocos',async()=>{
 const dados={nome:'Contato completo QA',sexo:'feminino',privado:true,telefones:[{numero:'+55 (83) 97777-3311'},{numero:'+55 (83) 3226-1188'}],endereco:{logradouro:'Rua QA',numero:'25',cidade:'João Pessoa',estado:'PB'},dados_bancarios:{banco:'Banco QA',agencia:'001',conta:'222-1',pix:'teste@exemplo.test'}};
 const criado=await request('/contatos','gerente','POST',dados);assert.equal(criado.status,201);const c=criado.dados.dados;
 assert.equal(c.telefone,'+5583977773311');assert.equal(c.telefones.length,2);assert.equal(c.endereco.numero,'25');assert.equal(c.dados_bancarios.conta,'222-1');
 assert.equal((await request('/contatos','gerente','POST',{nome:'Telefone repetido QA',telefones:[{numero:'+558332261188'}]})).status,409);
 assert.equal((await request('/contatos','gerente','POST',{nome:'Telefone primário repetido QA',telefone:'(83) 3226-1188'})).status,409);
 assert.equal((await request('/contatos/'+c.id,'corretor')).status,404);
 await request('/contatos/'+c.id,'gerente','PUT',{nome:c.nome,acesso_usuarios:[usuarios.corretor]});
 const liberado=await request('/contatos/'+c.id,'corretor');assert.equal(liberado.status,200);assert.equal(liberado.dados.dados.dados_bancarios,undefined);
 assert.equal((await request('/contatos/'+c.id,'corretor','PUT',{nome:c.nome,privado:false})).status,403);
 assert.equal((await request('/contatos/'+c.id,'corretor','PUT',{nome:c.nome,dados_bancarios:{pix:'alterado'}})).status,403);
 await request('/contatos/'+c.id,'gerente','PUT',{nome:c.nome,privado:false,bloqueados:[usuarios.corretor]});
 assert.equal((await request('/contatos/'+c.id,'corretor')).status,404);
 assert.ok(!(await request('/opcoes-cadastro','corretor')).dados.contatos.some(x=>x.id===c.id));
 const b=(await request('/contatos','gerente','POST',{nome:'Parente QA'})).dados.dados;
 assert.equal((await request('/contatos/'+c.id+'/relacoes','gerente','POST',{contato_id:b.id,tipo:'irma'})).status,200);
 assert.equal((await request('/contatos/'+b.id,'gerente')).dados.dados.relacoes[0].contato_id,c.id);
 assert.equal((await request('/contatos/'+b.id+'/relacoes','gerente','POST',{contato_id:c.id,tipo:'irma',remover:true})).status,200);
 assert.equal((await request('/contatos/'+c.id,'gerente')).dados.dados.relacoes.length,0);
 assert.equal((await request('/contatos/'+c.id+'/relacoes','gerente','POST',{contato_id:c.id,tipo:'conjuge'})).status,400);
 await request('/contatos/'+c.id,'gerente','PUT',{nome:c.nome,telefones:[{numero:'+5583977773311'}]});
 assert.equal((await request('/contatos','gerente','POST',{nome:'Número liberado QA',telefones:[{numero:'+558332261188'}]})).status,201);
 const papeis=await request('/contatos/'+c.id,'gerente','PUT',{nome:c.nome,papeis:['proprietario','lead']});
 assert.equal(papeis.status,200);assert.deepEqual((await request('/contatos/'+c.id,'gerente')).dados.dados.papeis_efetivos,[]);
});


test('foto de contato: formato, acesso privado, leitura e remoção',async()=>{
 const c=(await request('/contatos','gerente','POST',{nome:'Foto contato QA',privado:true})).dados.dados;
 const url=base+'/api/contatos/'+c.id+'/foto';
 const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aXioAAAAASUVORK5CYII=','base64');
 const up=(p,body=png,mime='image/png')=>fetch(url,{method:'PUT',headers:{Authorization:'Bearer '+tokens[p],'Content-Type':mime},body});
 assert.equal((await up('gerente')).status,200);
 assert.equal((await up('corretor')).status,404);
 assert.equal((await up('marketing')).status,403);
 assert.equal((await up('gerente',Buffer.from('<script>fake</script>'))).status,400);
 const r=await fetch(url,{headers:{Authorization:'Bearer '+tokens.gerente}});assert.equal(r.status,200);assert.equal(r.headers.get('cache-control'),'no-store');assert.deepEqual(Buffer.from(await r.arrayBuffer()),png);
 const ficha=(await request('/contatos/'+c.id,'gerente')).dados.dados;assert.equal(ficha.tem_foto,true);assert.equal(ficha.conteudo,undefined);
 assert.equal((await request('/contatos/'+c.id+'/foto','gerente','DELETE')).status,200);
 assert.equal((await request('/contatos/'+c.id+'/foto','gerente')).status,404);
});


test('contratos: versões, acesso, geração e arquivos externos',async()=>{
 const im=await criar('gerente');const contato=(await request('/contatos','gerente','POST',{nome:'Participante contrato QA'})).dados.dados;
 const pessoa={contato_id:contato.id,nome:'Ana de Teste',tipo_pessoa:'fisica',tratamento:'feminino',cpf:'111.222.333-44',endereco:'Rua Teste, 10, João Pessoa, PB'};
 let dados={imovel_id:im.id,titulo:'Locação QA',locadores:[{...pessoa,conjuge:{...pessoa,contato_id:null,nome:'Bruno de Teste',cpf:'93122233344',tratamento:'masculino'}}],locatarios:[{...pessoa,contato_id:null,nome:'Clara de Teste',cpf:'93222233344'}],fiadores:[],testemunhas:[],endereco_imovel:'Rua Exemplo, 100, João Pessoa, PB',inicio:'2026-10-10',fim:'2027-10-10',assinatura:'2026-10-10',cidade_assinatura:'João Pessoa',vencimento:'10',aluguel:'1500.00',garantia:'sem'};
 const r=await request('/contratos','gerente','POST',{dados});assert.equal(r.status,201);const id=r.dados.dados.id;dados=r.dados.dados.dados;assert.equal(r.dados.dados.pendencias.length,0);
 assert.equal((await request('/contratos/'+id,'corretor')).status,404);assert.equal((await request('/contratos','marketing')).status,403);
 assert.equal((await request('/contratos/'+id,'gerente','PUT',{dados:{...dados,titulo:'Versão nova'},versao:1})).status,200);
 assert.equal((await request('/contratos/'+id,'gerente','PUT',{dados,versao:1})).status,409);
 const detail=(await request('/contratos/'+id,'gerente')).dados.dados;assert.equal(detail.versoes.length,2);
 assert.equal((await pool.query('SELECT dados FROM contrato_versoes WHERE contrato_id=$1 AND versao=1',[id])).rows[0].dados.titulo,'Locação QA');
 async function download(tipo,perfil='gerente'){return fetch(base+'/api/contratos/'+id+'/baixar/'+tipo,{headers:{Authorization:'Bearer '+tokens[perfil]}});}
 assert.equal((await download('pdf','corretor')).status,403);const pdf=await download('pdf');assert.equal(pdf.status,200);assert.ok(pdf.headers.get('content-disposition').includes(encodeURIComponent('Versão nova.pdf')));const buffer=Buffer.from(await pdf.arrayBuffer());assert.equal(buffer.subarray(0,5).toString(),'%PDF-');const word=await download('docx');assert.equal(word.status,200);const docx=Buffer.from(await word.arrayBuffer());assert.equal(docx.subarray(0,2).toString(),'PK');
 const anexar=body=>fetch(base+'/api/contratos/'+id+'/documentos',{method:'POST',headers:{Authorization:'Bearer '+tokens.gerente,'Content-Type':'application/vnd.openxmlformats-officedocument.wordprocessingml.document','X-File-Name':'contrato.docx'},body});assert.equal((await anexar(Buffer.from('falso'))).status,400);const anexo=await anexar(docx);assert.equal(anexo.status,201);const arq=(await anexo.json()).dados;const dl=await fetch(base+'/api/contratos/'+id+'/documentos/'+arq.id,{headers:{Authorization:'Bearer '+tokens.gerente}});assert.deepEqual(Buffer.from(await dl.arrayBuffer()),docx);
 const privado=await request('/contratos','corretor','POST',{dados});assert.equal(privado.status,404);
 const ruim=await request('/contratos','gerente','POST',{dados:{...dados,aluguel:'NaN'}});assert.equal(ruim.status,400);
 const incompleto=await request('/contratos','gerente','POST',{dados:{...dados,imovel_id:(await criar('gerente')).id,locatarios:[]}});assert.equal(incompleto.status,201);assert.equal((await fetch(base+'/api/contratos/'+incompleto.dados.dados.id+'/baixar/pdf',{headers:{Authorization:'Bearer '+tokens.gerente}})).status,422);
});


test('contratos: configuração, sincronização, cônjuge exclusivo e rollback',async()=>{
 const cfg=(await request('/contratos/configuracao','gerente')).dados.dados;
 assert.equal(cfg.dados.indice_reajuste,'IGP-M');
 assert.equal((await request('/contratos/configuracao','corretor','PUT',{dados:cfg.dados,versao:cfg.versao})).status,403);
 const configNova={...cfg.dados,multa_atraso:'2'};
 assert.equal((await request('/contratos/configuracao','gerente','PUT',{dados:configNova,versao:cfg.versao})).status,200);
 assert.equal((await request('/contratos/configuracao','gerente','PUT',{dados:configNova,versao:cfg.versao})).status,409);
 const im=await criar('gerente');
 const criarPessoa=async nome=>(await request('/contatos','gerente','POST',{nome})).dados.dados;
 const a=await criarPessoa('Contrato regras A'),b=await criarPessoa('Contrato regras B'),c=await criarPessoa('Contrato regras C'),x=await criarPessoa('Contrato regras X');
 const pessoa=(ct,cpf)=>({contato_id:ct.id,nome:ct.nome,tipo_pessoa:'fisica',tratamento:'feminino',cpf,nacionalidade:'Brasileira',estado_civil:'Casada',profissao:'Professora',endereco:'Rua Teste 20'});
 const dados={versao_formulario:2,imovel_id:im.id,locadores:[{...pessoa(a,'94122233344'),conjuge:pessoa(b,'94222233344')}],locatarios:[pessoa(c,'94322233344')],fiadores:[],testemunhas:[],endereco_imovel:'Rua Teste 20',inicio:'2025-05-22',fim:'2026-05-22',assinatura:'2025-05-22',vencimento:'2025-06-01',cidade_assinatura:'João Pessoa',aluguel:'1000.00',condominio_incluso:true,agua_inclusa:true,gas_incluso:false,pagamento:'pix',indice_reajuste:'IGP-M',garantia:'caucao',garantia_valor:'1000.00',clausula_garantia:cfg.dados.clausula_caucao,padroes:cfg.dados};
 const save=await request('/contratos','gerente','POST',{dados});assert.equal(save.status,201,JSON.stringify(save.dados));assert.deepEqual(save.dados.dados.pendencias,[]);
 const atualizado=(await request('/contatos/'+a.id,'gerente')).dados.dados;assert.equal(atualizado.profissao,'Professora');assert.equal(atualizado.nacionalidade,'Brasileira');
 const op=(await request('/contatos/'+a.id+'/conjuges','gerente')).dados.dados;assert.equal(op.conjuge_id,b.id);
 const livres=(await request('/contatos/'+x.id+'/conjuges','gerente')).dados.dados.opcoes;assert.ok(!livres.some(p=>p.id===a.id||p.id===b.id));
 const repetido=await request('/contratos','gerente','POST',{dados:{...dados,locatarios:[dados.locadores[0]]}});assert.equal(repetido.status,400);
 const conflito=await request('/contratos','gerente','POST',{dados:{...dados,locadores:[{...pessoa(x,'94422233344'),conjuge:pessoa(b,'94222233344')}]}});assert.equal(conflito.status,409);
 assert.equal((await request('/contatos/'+x.id,'gerente')).dados.dados.profissao,null);
 const alterado=structuredClone(save.dados.dados.dados);alterado.locadores[0].profissao='Outra profissão';
 assert.equal((await request('/contratos/'+save.dados.dados.id,'gerente','PUT',{dados:alterado,versao:1})).status,200);
 assert.equal((await request('/contatos/'+a.id,'gerente')).dados.dados.profissao,'Professora');
 assert.equal((await request('/contratos','gerente','POST',{dados:{...dados,fim:'2025-05-21'}})).status,400);
 assert.equal((await request('/contratos','gerente','POST',{dados:{...dados,vencimento:'2025-02-30'}})).status,400);
 const texto=require('../../src/services/contratoBase').conteudo(save.dados.dados.dados).secoes.map(s=>s.texto).join(' ');assert.ok(texto.includes('Pagamento: Pix'));assert.ok(texto.includes('Condomínio: incluso'));assert.ok(!texto.includes('{garantia_valor}'));
 const rel=(await pool.query("SELECT relacao_id FROM contato_conjuges WHERE contato_id=$1",[a.id])).rows[0];await pool.query('DELETE FROM contato_relacoes WHERE id=$1',[rel.relacao_id]);assert.equal((await pool.query('SELECT * FROM contato_conjuges WHERE contato_id=ANY($1::uuid[])',[[a.id,b.id]])).rowCount,0);
});


test('contratos por modalidade: metadados, PDF inline e histórico após anexo',async()=>{
 const im=await criar('gerente'),a=(await request('/contatos','gerente','POST',{nome:'Vendedor modalidade'})).dados.dados,b=(await request('/contatos','gerente','POST',{nome:'Comprador modalidade'})).dados.dados;
 const d={externo:true,modalidade:'venda',imovel_id:im.id,titulo:'Venda externa QA',locadores:[{contato_id:a.id,nome:a.nome}],locatarios:[{contato_id:b.id,nome:b.nome}],aluguel:'200000.00',inicio:'2026-10-11'};
 assert.equal((await request('/contratos','gerente','POST',{dados:{...d,aluguel:''}})).status,400);
 assert.equal((await request('/contratos','gerente','POST',{dados:{...d,modalidade:'temporada',fim:'2026-10-10'}})).status,400);
 const r=await request('/contratos','gerente','POST',{dados:d});assert.equal(r.status,201,JSON.stringify(r.dados));const id=r.dados.dados.id;
 const sale=await request('/contratos?modalidade=venda','gerente');assert.ok(sale.dados.dados.some(c=>c.id===id&&c.valor==='200000.00'));assert.ok(!(await request('/contratos?modalidade=locacao','gerente')).dados.dados.some(c=>c.id===id));
 const upload=await fetch(base+'/api/contratos/'+id+'/documentos',{method:'POST',headers:{Authorization:'Bearer '+tokens.gerente,'Content-Type':'application/pdf','X-File-Name':'Externo.pdf'},body:Buffer.from('%PDF-1.4\nfixture')});assert.equal(upload.status,201);const file=(await upload.json()).dados;
 const view=await fetch(base+'/api/contratos/'+id+'/documentos/'+file.id+'?visualizar=1',{headers:{Authorization:'Bearer '+tokens.gerente}});assert.equal(view.status,200);assert.ok(view.headers.get('content-disposition').startsWith('inline'));assert.ok(view.headers.get('content-disposition').includes(encodeURIComponent('Venda externa QA.pdf')));
 assert.equal((await request('/contratos/'+id,'corretor')).status,404);
 assert.equal((await request('/contratos/'+id,'gerente','PUT',{dados:{...d,titulo:'Metadados atualizados'},versao:1})).status,200);
 const atual=(await request('/contratos?modalidade=venda','gerente')).dados.dados.find(c=>c.id===id);assert.equal(atual.arquivo.id,file.id);
 const h=(await request('/contratos/'+id,'gerente')).dados.dados;assert.equal(h.versoes.length,2);assert.equal(h.arquivos.length,1);
});

test('contratos: confirmação, concorrência, exclusão e liberação do imóvel',async()=>{
 const im=await criar('gerente'),a=(await request('/contatos','gerente','POST',{nome:'Exclusão vendedor'})).dados.dados,b=(await request('/contatos','gerente','POST',{nome:'Exclusão comprador'})).dados.dados;
 const dados={externo:true,modalidade:'venda',imovel_id:im.id,titulo:'Excluir QA',locadores:[{contato_id:a.id,nome:a.nome}],locatarios:[{contato_id:b.id,nome:b.nome}],aluguel:'200000',inicio:'2026-10-11'};
 const tentativas=await Promise.all([request('/contratos','gerente','POST',{dados}),request('/contratos','gerente','POST',{dados})]);
 assert.deepEqual(tentativas.map(r=>r.status).sort(),[201,409]);const c=tentativas.find(r=>r.status===201).dados.dados;
 assert.equal((await request('/opcoes-cadastro','gerente')).dados.imoveis.find(i=>i.id===im.id).possui_contrato,true);
 assert.equal((await request('/contratos/'+c.id,'gerente','PUT',{dados,versao:1})).status,200);
 const upload=await fetch(base+'/api/contratos/'+c.id+'/documentos',{method:'POST',headers:{Authorization:'Bearer '+tokens.gerente,'Content-Type':'application/pdf','X-File-Name':'Teste.pdf'},body:Buffer.from('%PDF-1.4 fixture')});assert.equal(upload.status,201);const arquivo=(await upload.json()).dados;
 assert.equal((await request('/contratos/'+c.id,'corretor','DELETE',{confirmar:true,versao:2})).status,403);
 assert.equal((await request('/contratos/'+c.id,'gerente','DELETE',{versao:2})).status,400);
 assert.equal((await request('/contratos/'+c.id,'gerente','DELETE',{confirmar:true,versao:1})).status,409);
 assert.equal((await request('/contratos/'+c.id,'gerente','DELETE',{confirmar:true,versao:2})).status,204);
 assert.equal((await request('/contratos/'+c.id,'gerente')).status,404);
 assert.equal((await request('/contratos/'+c.id+'/documentos/'+arquivo.id,'gerente')).status,404);
 assert.ok(!(await request('/contratos','gerente')).dados.dados.some(x=>x.id===c.id));
 assert.equal((await pool.query('SELECT count(*)::int n FROM contrato_versoes WHERE contrato_id=$1',[c.id])).rows[0].n,2);
 assert.equal((await pool.query('SELECT count(*)::int n FROM contrato_arquivos WHERE contrato_id=$1',[c.id])).rows[0].n,1);
 assert.equal((await request('/opcoes-cadastro','gerente')).dados.imoveis.find(i=>i.id===im.id).possui_contrato,false);
 assert.equal((await request('/contratos','gerente','POST',{dados})).status,201);
});
test('dados de teste: repetíveis, completos, cônjuges e contratos aleatórios sem reutilizar imóvel',async()=>{
 const seed=require('../../scripts/dados-teste-contratos');
 const primeiro=await seed.inserir(usuarios.gerente);assert.equal(primeiro.novosContatos,25);assert.equal(primeiro.novosImoveis,10);
 const segundo=await seed.inserir(usuarios.gerente);assert.equal(segundo.novosContatos,0);assert.equal(segundo.novosImoveis,0);
 const pessoas=(await pool.query('SELECT * FROM contatos WHERE id=ANY($1::uuid[])',[seed.idsPessoas])).rows;assert.equal(pessoas.length,25);
 for(const p of pessoas)for(const k of ['cpf','rg','telefone','email','endereco_completo','nacionalidade','estado_civil','profissao'])assert.ok(p[k],p.nome+': '+k);
 assert.equal((await pool.query('SELECT count(*)::int n FROM contato_conjuges WHERE contato_id=ANY($1::uuid[])',[seed.idsPessoas])).rows[0].n,12);
 const imoveis=(await pool.query('SELECT * FROM imoveis WHERE id=ANY($1::uuid[])',[seed.idsImoveis])).rows;assert.equal(imoveis.length,10);assert.ok(imoveis.every(i=>!i.publicado_site&&!i.publicar_portais));
 for(const garantia of ['fiador','seguro','caucao']){
  const p=await seed.prepararContrato(garantia,usuarios.gerente);assert.ok(seed.idsImoveis.includes(p.dados.imovel_id));
  p.dados.locatarios.forEach(x=>{x.endereco='';if(x.conjuge)x.conjuge.endereco='';});
  assert.deepEqual(require('../../src/services/contratoBase').pendencias(p.dados),[]);
  const formulario=await import('../../../web/lib/contrato-formulario.js');assert.deepEqual(formulario.validarFormulario(p.dados),{});
  const r=await request('/contratos','gerente','POST',{dados:p.dados});assert.equal(r.status,201,JSON.stringify(r.dados));
  const outro=await seed.prepararContrato(garantia,usuarios.gerente);assert.notEqual(outro.dados.imovel_id,p.dados.imovel_id);
 }
});

test('download de modelo base exige gestão e não lê contatos ou imóveis',async()=>{
 const url='/contratos/modelo-base?modalidade=locacao&garantia=fiador';
 assert.equal((await fetch(base+'/api'+url)).status,401);
 for(const p of ['corretor','marketing','financeiro'])assert.equal((await request(url,p)).status,403);
 assert.equal((await request('/contratos/modelo-base?modalidade=temporada','gerente')).status,400);
 assert.equal((await request('/contratos/modelo-base?modalidade=locacao&garantia=../fiador','gerente')).status,400);
 const r=await fetch(base+'/api'+url,{headers:{Authorization:'Bearer '+tokens.gerente}});assert.equal(r.status,200);assert.match(r.headers.get('content-disposition'),/^attachment/);assert.match(r.headers.get('content-type'),/wordprocessingml/);
 const zip=await require('jszip').loadAsync(Buffer.from(await r.arrayBuffer())),xml=await zip.file('word/document.xml').async('string');assert.match(xml.replace(/<[^>]*>/g,''),/NOME COMPLETO DO LOCATÁRIO/);assert.match(xml,/FF0000/);assert.ok(!/\bxxx?\b|Pessoa A|Rua de Teste/.test(xml));
});
