// Exercita o build real do Next + Express + PostgreSQL, sem tocar nos cadastros reais.
const assert = require('node:assert/strict');
const { randomBytes } = require('node:crypto');
const { spawn } = require('node:child_process');
const net = require('node:net');
const path = require('node:path');
const fs = require('node:fs');
const os = require('node:os');
const pastaFotosTeste = fs.mkdtempSync(path.join(os.tmpdir(), 'crm-web-fotos-'));
process.env.UPLOAD_DIR = pastaFotosTeste;
const { Pool } = require('pg');
const bcrypt = require('bcryptjs');
const pool = require('../src/db/pool');
const migrar = require('../scripts/migrar');

const schema = `crm_teste_${randomBytes(8).toString('hex')}`;
const admin = new Pool({ ...pool.options, password: pool.options.password, max: 1 });
pool.options.options = `-c search_path=${schema}`;
process.env.JWT_SECRET = randomBytes(48).toString('hex');
process.env.LOGIN_TERMOS_URL = 'https://teste.example/termos';
process.env.LOGIN_PRIVACIDADE_URL = 'https://teste.example/privacidade';
process.env.LOGIN_LEGAL_REVISAO = 'teste-1';
const { configLogin } = require('../src/services/configLogin');
let api, web, base, logs = '';
const esperar = ms => new Promise(resolve => setTimeout(resolve, ms));

async function portaLivre() {
  const servidor = net.createServer();
  await new Promise(resolve => servidor.listen(0, '127.0.0.1', resolve));
  const porta = servidor.address().port;
  await new Promise(resolve => servidor.close(resolve));
  return porta;
}
async function chamar(caminho, { cookie, method = 'GET', body, origin = base } = {}) {
  if(caminho==='/api/imoveis'&&method==='POST'&&body)body={logradouro:'Rua de Teste',bairro:'Centro',cidade:'João Pessoa',estado:'PB',cep:'58010000',...body};
  return fetch(`${base}${caminho}`, { method, redirect: 'manual', headers: { Origin: origin, 'Content-Type': 'application/json', ...(cookie ? { Cookie: cookie } : {}) }, ...(body !== undefined ? { body: JSON.stringify(body) } : {}) });
}
async function login(perfil) {
  const resposta = await chamar('/api/login', { method: 'POST', body: { email: `${perfil}@teste.example`, senha: 'Senha-visual-123' } });
  assert.equal(resposta.status, 200);
  const dados = await resposta.json();
  assert.equal(dados.token, undefined);
  const cookie = resposta.headers.get('set-cookie');
  assert.match(cookie, /HttpOnly/i); assert.match(cookie, /SameSite=strict/i);
  return cookie.split(';')[0];
}
async function verificarRedirecionamento(resposta, destino) {
  if (resposta.status === 307) { assert.equal(resposta.headers.get('location'), destino); return; }
  // Com loading.js, o Next pode transmitir o shell antes de emitir o redirect.
  assert.equal(resposta.status, 200);
  const html = await resposta.text();
  assert.ok(html.includes('NEXT_REDIRECT') && html.includes(destino), 'A página deve redirecionar sem renderizar conteúdo protegido.');
}

async function executar() {
  await admin.query(`CREATE SCHEMA ${schema}`);
  assert.equal((await pool.query('SELECT current_schema() AS schema')).rows[0].schema, schema);
  await migrar(true);
  const hash = await bcrypt.hash('Senha-visual-123', 10);
  for (const perfil of ['administrador', 'gerente', 'corretor', 'financeiro', 'marketing']) await pool.query('INSERT INTO usuarios (nome, email, senha_hash, perfil) VALUES ($1, $2, $3, $4)', [perfil, `${perfil}@teste.example`, hash, perfil]);
  api = require('../src/app').listen(0, '127.0.0.1');
  await new Promise(resolve => api.once('listening', resolve));
  const porta = await portaLivre();
  base = `http://localhost:${porta}`;
  const webDir = path.resolve(__dirname, '../../web');
  web = spawn(process.execPath, [path.join(webDir, 'node_modules/next/dist/bin/next'), 'start', '-p', String(porta)], {
    cwd: webDir, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'],
    env: { ...process.env, API_URL: `http://127.0.0.1:${api.address().port}`, APP_ORIGIN: base, SESSION_COOKIE_SECURE: 'false', NEXT_TELEMETRY_DISABLED: '1' },
  });
  web.stdout.on('data', data => { logs += data; });
  web.stderr.on('data', data => { logs += data; });
  let pronto = false;
  for (let i = 0; i < 60; i++) {
    if (web.exitCode !== null) throw new Error(logs);
    try { if ((await chamar('/login')).status === 200) { pronto = true; break; } } catch { /* Inicializando. */ }
    await esperar(500);
  }
  assert.ok(pronto, `Next não iniciou: ${logs}`);
  const telaLogin = await (await chamar('/login')).text();
  for (const texto of ['garcia-logo-simples.png', 'Mostrar senha', 'Termos e condições de uso', 'Política de Privacidade', 'ENTRAR', '/esqueci-senha', 'placeholder="E-mail"', 'placeholder="Senha"']) assert.ok(telaLogin.includes(texto), texto);
  assert.ok(!telaLogin.includes('type="checkbox"'));
  assert.equal((await chamar('/garcia-logo-simples.png')).status, 200);
  assert.equal((await chamar('/api/login/config')).status, 200);
  for (const url of ['/esqueci-senha', '/redefinir-senha']) assert.equal((await chamar(url)).status, 200);
  assert.equal((await chamar('/api/esqueci-senha', { method: 'POST', origin: 'https://outra.example', body: { email: 'corretor@teste.example' } })).status, 403);
  assert.equal((await chamar('/api/redefinir-senha', { method: 'POST', body: { token: 'invalido', senha: 'Nova-senha-123' } })).status, 400);
  assert.equal((await chamar('/api/login', { method: 'POST', body: { email: 'corretor@teste.example', senha: 'Senha-visual-123' } })).status, 200);
  for (const url of ['/', '/imovel/novo', '/usuarios/novo', '/solicitacoes-exclusao']) {
    await verificarRedirecionamento(await chamar(url), '/login');
  }
  assert.equal((await chamar('/api/login', { method: 'POST', origin: 'https://outra-origem.example', body: {} })).status, 403);
  assert.equal((await chamar('/api/imoveis')).status, 401);
  const cookies = {};
  for (const perfil of ['administrador', 'gerente', 'corretor', 'financeiro', 'marketing']) cookies[perfil] = await login(perfil);
  const catalogo = await chamar('/api/caracteristicas', { cookie: cookies.financeiro });
  assert.equal(catalogo.status, 200); assert.equal((await catalogo.json()).dados.length, 85);
  const criado = await chamar('/api/imoveis', { cookie: cookies.corretor, method: 'POST', body: { titulo: 'Casa com jardim para teste', tipo_imovel: 'Casa de Condomínio', finalidade: 'venda_aluguel', valor_venda: 450000, valor_aluguel: 2400, quartos: '', area_util: '92.50', cidade: 'Juazeiro do Norte', estado: 'CE', em_condominio: true, nome_condominio: 'Residencial de teste', caracteristicas: ['suite_master', 'churrasqueira_privativa', 'churrasqueira_condominio'] } });
  assert.equal(criado.status, 201); const imovel = (await criado.json()).dados;
  const compartilhado = await chamar('/api/imoveis', { method: 'POST', cookie: cookies.gerente, body: { titulo: 'Apartamento com varanda no Bessa', tipo_imovel: 'apartamento', finalidade: 'venda', valor_venda: 680000, bairro: 'Bessa', cidade: 'João Pessoa', estado: 'PB', visivel_corretores: true } });
  assert.equal(compartilhado.status, 201);
  const imovelCompartilhado = (await compartilhado.json()).dados;
  const pedidoEdicao = await chamar(`/api/imoveis/${imovelCompartilhado.id}`, { method: 'PUT', cookie: cookies.corretor, body: { valor_venda: 650000, descricao: 'Apartamento com varanda ampla e vista para o mar. Visitas mediante agendamento.' } });
  assert.equal(pedidoEdicao.status, 202);
  const pedidoId = (await pedidoEdicao.json()).solicitacao_id;
  const pedidosHtml = await (await chamar('/solicitacoes-edicao', { cookie: cookies.gerente })).text();
  assert.ok(pedidosHtml.includes('ALTERAÇÃO PROPOSTA')); assert.ok(pedidosHtml.includes('680.000'));
  const marketingHtml = await (await chamar('/', { cookie: cookies.marketing })).text();
  assert.ok(!marketingHtml.includes('href="/imovel/novo"'));
  assert.ok(!marketingHtml.includes('href="/solicitacoes-edicao"'));
  await verificarRedirecionamento(await chamar('/solicitacoes-edicao', { cookie: cookies.marketing }), '/?aviso=sem-permissao');
  if (process.env.CRM_QA_VISUAL === '1') {
    const fotosReais = (await admin.query('SELECT f.url FROM imovel_fotos f JOIN imoveis i ON i.id=f.imovel_id WHERE f.is_capa=TRUE AND f.url LIKE $1 ORDER BY i.criado_em DESC LIMIT 4', ['https://%'])).rows;
    const exemplos = [
      {titulo:'Casa com jardim em Altiplano',tipo_imovel:'casa',bairro:'Altiplano',valor_venda:1250000,area_util:240,quartos:4},
      {titulo:'Apartamento iluminado em Manaíra',tipo_imovel:'apartamento',bairro:'Manaíra',valor_venda:490000,area_util:86,quartos:3},
      {titulo:'Terreno para construir novos planos',tipo_imovel:'terreno',bairro:'Portal do Sol',valor_venda:320000,area_util:360,quartos:0}
    ];
    for (let n=0;n<exemplos.length;n++) await chamar('/api/imoveis',{method:'POST',cookie:cookies.gerente,body:{...exemplos[n],cidade:'João Pessoa',estado:'PB',finalidade:'venda',visivel_corretores:true,fotos:fotosReais.length?fotosReais.slice(0,2).map(f=>f.url):[]}});
  }
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aXioAAAAASUVORK5CYII=', 'base64');
  const uploadUrl = `${base}/api/imoveis/${imovel.id}/fotos`;
  assert.equal((await fetch(uploadUrl, { method: 'POST', headers: { Origin: 'https://outra.example', Cookie: cookies.corretor, 'Content-Type': 'image/png' }, body: png })).status, 403);
  const envioFoto = await fetch(uploadUrl, { method: 'POST', headers: { Origin: base, Cookie: cookies.corretor, 'Content-Type': 'image/png' }, body: png });
  assert.equal(envioFoto.status, 201);
  const fotoLocal = (await envioFoto.json()).dados[0];
  assert.equal((await chamar(fotoLocal.url)).status, 401);
  const imagemLocal = await chamar(fotoLocal.url, { cookie: cookies.corretor });
  assert.equal(imagemLocal.status, 200);
  assert.deepEqual(Buffer.from(await imagemLocal.arrayBuffer()), png);
  const galeriaHtml = await (await chamar(`/imovel/${imovel.id}`, { cookie: cookies.corretor })).text();
  assert.ok(galeriaHtml.includes('Editar mídia'));
  const midiaHtml = await (await chamar(`/imovel/${imovel.id}/midia`, { cookie: cookies.corretor })).text();
  assert.ok(midiaHtml.includes('Adicionar fotos'));
  assert.match(midiaHtml,/<button[^>]*>Adicionar fotos<\/button>/);
  assert.match(midiaHtml,/<input[^>]*hidden=""[^>]*aria-label="Selecionar fotos"/);
  await chamar('/api/imoveis/'+imovel.id,{cookie:cookies.gerente,method:'PUT',body:{publicar_portais:true}});
  const olx=await chamar('/api/integracoes/grupo-olx',{cookie:cookies.gerente});assert.equal(olx.status,200);
  assert.ok((await olx.json()).dados.imoveis.some(i=>i.id===imovel.id));
  const olxPagina=await (await chamar('/integracoes/grupo-olx',{cookie:cookies.gerente})).text();
  assert.ok(olxPagina.includes('Conferir características'));assert.ok(olxPagina.includes('Baixar XML para revisão'));
  assert.equal((await chamar('/api/integracoes/grupo-olx',{cookie:cookies.corretor})).status,403);
  await verificarRedirecionamento(await chamar('/integracoes/grupo-olx',{cookie:cookies.corretor}),'/?aviso=sem-permissao');

  assert.ok(galeriaHtml.includes(fotoLocal.url));
  const pdf=Buffer.from('%PDF-1.4\n1 0 obj<</Type/Catalog>>endobj\n%%EOF');
  const doc=await fetch(base+'/api/imoveis/'+imovel.id+'/documentos?tipo=ficha_cadastral',{method:'POST',headers:{Origin:base,Cookie:cookies.corretor,'Content-Type':'application/pdf','X-File-Name':encodeURIComponent('Ficha de teste.pdf')},body:pdf});
  assert.equal(doc.status,201);const docId=(await doc.json()).dados.id;
  const docBaixado=await chamar('/api/documentos/'+docId,{cookie:cookies.corretor});assert.equal(docBaixado.status,200);assert.ok(docBaixado.headers.get('content-disposition').includes('attachment'));assert.deepEqual(Buffer.from(await docBaixado.arrayBuffer()),pdf);
  assert.equal((await chamar('/api/documentos/'+docId,{cookie:cookies.marketing})).status,404);
  const evento=await chamar('/api/arquivo',{cookie:cookies.gerente,method:'POST',body:{dados:{tipo_imovel:'terreno',finalidade:'venda',bairro:'Centro',cidade:'João Pessoa',estado:'PB'},data_evento:'2020-06-15',origem:'externo'}});assert.equal(evento.status,201);const arquivoId=(await evento.json()).dados.id;
  assert.equal((await chamar('/arquivo/'+arquivoId,{cookie:cookies.gerente})).status,200);
  assert.equal((await chamar('/api/opcoes-cadastro',{cookie:cookies.gerente})).status,200);
  const novoFechamento=await chamar('/api/imoveis',{cookie:cookies.gerente,method:'POST',body:{titulo:'Negócio para fechamento',tipo_imovel:'casa',finalidade:'venda',valor_venda:350000}});
  assert.equal(novoFechamento.status,201);
  const imovelFechamento=(await novoFechamento.json()).dados;
  const fichaFechamento=await (await chamar(`/imovel/${imovelFechamento.id}`,{cookie:cookies.gerente})).text();
  assert.ok(fichaFechamento.includes('Registrar fechamento'));
  const fechamento=await chamar(`/api/imoveis/${imovelFechamento.id}/fechamento`,{cookie:cookies.gerente,method:'POST',body:{modalidade:'venda',data_evento:'2026-01-20',valor:340000,atualizado_em:imovelFechamento.atualizado_em}});
  assert.equal(fechamento.status,201);
  const eventoFechamento=await fechamento.json();
  assert.equal((await chamar(`/arquivo/${eventoFechamento.evento_id}`,{cookie:cookies.gerente})).status,200);
  const historicoFechamento=await (await chamar(`/api/imoveis/${imovelFechamento.id}`,{cookie:cookies.gerente})).json();
  assert.equal(historicoFechamento.dados.fechamentos.length,1);
  assert.equal(historicoFechamento.dados.status,'vendido');


  const novoContato=await chamar('/api/contatos',{cookie:cookies.gerente,method:'POST',body:{nome:'Marina Almeida · teste',telefone:'(83) 98888-2211',email:'marina@teste.example',papeis:['lead']}});assert.equal(novoContato.status,201);const contatoId=(await novoContato.json()).dados.id;
  assert.equal((await chamar('/api/contatos',{cookie:cookies.gerente,method:'POST',body:{nome:'Duplicado teste',telefone:'+55 83 98888 2211'}})).status,409);
  assert.equal((await chamar('/api/contatos/'+contatoId+'/vinculos',{cookie:cookies.gerente,method:'POST',body:{imovel_id:imovelCompartilhado.id,papel:'inquilino'}})).status,200);
  assert.equal((await chamar('/api/contatos/'+contatoId+'/historico',{cookie:cookies.gerente,method:'POST',body:{texto:'Contato de demonstração: visita combinada com a equipe.'}})).status,201);
  const docsContato=`/api/contatos/${contatoId}/documentos`;
  const metaDoc=new URLSearchParams({tipo:'identidade',finalidade:'Preparar contrato solicitado pelo titular',base_legal:'procedimentos_contratuais',justificativa:'Solicitação registrada no atendimento de teste',revisar_em:'2099-12-31'});
  const docContatoUp=await fetch(base+docsContato+'?'+metaDoc,{method:'POST',headers:{Origin:base,Cookie:cookies.gerente,'Content-Type':'application/pdf','X-File-Name':'Documento-teste.pdf'},body:pdf});assert.equal(docContatoUp.status,201);const docContatoId=(await docContatoUp.json()).dados.id;
  const fotoContato=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aXioAAAAASUVORK5CYII=','base64');
  const fotoUrl='/api/contatos/'+contatoId+'/foto';
  assert.equal((await fetch(base+fotoUrl,{method:'PUT',headers:{Origin:base,Cookie:cookies.gerente,'Content-Type':'image/png'},body:fotoContato})).status,200);
  const fotoGet=await chamar(fotoUrl,{cookie:cookies.gerente});assert.equal(fotoGet.status,200);assert.deepEqual(Buffer.from(await fotoGet.arrayBuffer()),fotoContato);
  assert.equal((await chamar(fotoUrl)).status,401);
  const listaContatosHtml=await (await chamar('/contatos',{cookie:cookies.gerente})).text();assert.ok(listaContatosHtml.includes('Nenhum contato selecionado'));assert.ok(listaContatosHtml.includes('crm-contacts-split'));
  for(const pais of ['BR','AR','DE','US','PT','JP'])assert.equal((await chamar('/flags/'+pais+'.svg')).status,200);
  const modalidadesHtml=await (await chamar('/contratos',{cookie:cookies.gerente})).text();assert.ok(modalidadesHtml.includes('Download contrato base'));
  const baseWord=await chamar('/api/contratos/modelo-base?modalidade=venda',{cookie:cookies.gerente});assert.equal(baseWord.status,200);assert.match(baseWord.headers.get('content-type'),/wordprocessingml/);assert.equal(Buffer.from(await baseWord.arrayBuffer()).subarray(0,2).toString(),'PK');assert.equal((await chamar('/api/contratos/modelo-base?modalidade=venda',{cookie:cookies.corretor})).status,403);
  const contratosHtml=await (await chamar('/contratos/novo',{cookie:cookies.gerente})).text();assert.ok(contratosHtml.includes('Participantes'));assert.ok(contratosHtml.includes('Contrato externo'));
  const contratoPessoa={nome:'Pessoa contrato web',tipo_pessoa:'fisica',tratamento:'feminino',cpf:'11122233344',endereco:'Rua de teste, 10'};
  const contratoWeb=await chamar('/api/contratos',{cookie:cookies.gerente,method:'POST',body:{dados:{imovel_id:imovel.id,locadores:[contratoPessoa],locatarios:[{...contratoPessoa,nome:'Outra pessoa web',cpf:'95122233344'}],fiadores:[],testemunhas:[],endereco_imovel:'Rua de teste, 10',inicio:'2026-10-10',fim:'2027-10-10',assinatura:'2026-10-10',cidade_assinatura:'João Pessoa',aluguel:'1500.00',vencimento:'10'}}});assert.equal(contratoWeb.status,201);const contratoWebId=(await contratoWeb.json()).dados.id;
  const contratoPdf=await chamar('/api/contratos/'+contratoWebId+'/baixar/pdf',{cookie:cookies.gerente});assert.equal(contratoPdf.status,200);assert.equal(Buffer.from(await contratoPdf.arrayBuffer()).subarray(0,5).toString(),'%PDF-');assert.equal((await chamar('/api/contratos/'+contratoWebId+'/baixar/docx',{cookie:cookies.corretor})).status,403);
  const contratoWord=await chamar('/api/contratos/'+contratoWebId+'/baixar/docx',{cookie:cookies.gerente});assert.equal(contratoWord.status,200);const wordBuffer=Buffer.from(await contratoWord.arrayBuffer());assert.equal((await fetch(base+'/api/contratos/'+contratoWebId+'/documentos',{method:'POST',headers:{Origin:base,Cookie:cookies.gerente,'Content-Type':'application/vnd.openxmlformats-officedocument.wordprocessingml.document','X-File-Name':'Externo.docx'},body:wordBuffer})).status,201);
  assert.equal((await chamar('/contratos/'+contratoWebId,{cookie:cookies.gerente})).status,200);
  for(const rota of ['/contratos?modalidade=locacao','/contratos?modalidade=venda','/contratos?modalidade=temporada','/contratos/'+contratoWebId+'/ver','/contratos/'+contratoWebId+'/visualizar'])assert.equal((await chamar(rota,{cookie:cookies.gerente})).status,200,rota);
  assert.match(await (await chamar('/contratos/11111111-1111-4111-8111-111111111111/ver',{cookie:cookies.gerente})).text(),/NEXT_HTTP_ERROR_FALLBACK;404|This page could not be found/);
  const contratoDetalhe=(await (await chamar('/api/contratos/'+contratoWebId,{cookie:cookies.gerente})).json()).dados;
  const externoPdf=await chamar('/api/contratos/'+contratoWebId+'/documentos/'+contratoDetalhe.arquivos[0].id+'?formato=pdf&visualizar=1',{cookie:cookies.gerente});assert.equal(externoPdf.status,200);assert.equal(Buffer.from(await externoPdf.arrayBuffer()).subarray(0,5).toString(),'%PDF-');assert.ok(externoPdf.headers.get('content-disposition').startsWith('inline'));

  const novoContatoHtml=await (await chamar('/contatos/novo',{cookie:cookies.gerente})).text();for(const texto of ['Nome completo','Conta bancária','Tipo de chave','Foto do contato','Adicionar Documento','Contato privado'])assert.ok(novoContatoHtml.includes(texto),texto);
  const docContatoGet=await chamar(docsContato+'/'+docContatoId,{cookie:cookies.gerente});assert.equal(docContatoGet.status,200);assert.deepEqual(Buffer.from(await docContatoGet.arrayBuffer()),pdf);assert.equal(docContatoGet.headers.get('cache-control'),'no-store');
  assert.equal((await chamar(docsContato+'/'+docContatoId,{cookie:cookies.marketing})).status,403);
  assert.equal((await chamar(docsContato+'/'+docContatoId)).status,401);
  assert.equal((await chamar(docsContato+'/'+docContatoId,{cookie:cookies.gerente,method:'DELETE',origin:'https://outro.example'})).status,403);
  const contatosHtml=await (await chamar('/contatos?tipo=recentes',{cookie:cookies.gerente})).text();assert.ok(contatosHtml.includes('Marina Almeida'));assert.ok(contatosHtml.includes('Recentes'));
  const contatoHtml=await (await chamar('/contatos/'+contatoId,{cookie:cookies.gerente})).text();assert.ok(contatoHtml.includes('Imóveis vinculados'));assert.ok(contatoHtml.includes('Contato de demonstração'));
  await verificarRedirecionamento(await chamar('/contatos',{cookie:cookies.marketing}),'/?aviso=sem-permissao');
  const gestaoHtml=await (await chamar('/administracao',{cookie:cookies.gerente})).text();assert.ok(gestaoHtml.includes('Gerente'));assert.ok(gestaoHtml.includes('Revisar alterações'));assert.ok(!gestaoHtml.includes('href="/usuarios/novo"'));
  const adminHtml=await (await chamar('/administracao',{cookie:cookies.administrador})).text();assert.ok(adminHtml.includes('href="/usuarios/novo"'));
  const novoArquivoHtml=await (await chamar('/imovel/novo?tipo=arquivo',{cookie:cookies.gerente})).text();assert.match(novoArquivoHtml,/<option value="sim" selected="">Imóvel para arquivo/);
  const arquivoHtml=await (await chamar('/arquivo/'+arquivoId,{cookie:cookies.gerente})).text();assert.ok(arquivoHtml.includes('Registro histórico protegido'));assert.ok(!arquivoHtml.includes('Editar evento histórico'));
  const formHtml=await (await chamar('/imovel/novo',{cookie:cookies.gerente})).text();assert.ok(formHtml.includes('Título do anúncio (100)'));assert.ok(formHtml.includes('crm-publication-switches'));assert.ok(!formHtml.includes('Cônjuge'));
  if(process.env.CRM_QA_VISUAL==='1')console.log(`QA contatos: ${base}/contatos/${contatoId} | Arquivo: ${base}/arquivo/${arquivoId}`);
  if (process.env.CRM_QA_VISUAL === '1') {
    console.log(`QA de aprovações: ${base}/solicitacoes-edicao`);
    console.log(`QA visual temporário: ${base}/imovel/${imovel.id}`);
    console.log('Pressione Enter para continuar e limpar os dados de teste.');
    await new Promise(resolve => process.stdin.once('data', resolve));
    process.stdin.pause();
  }
  const pendencias = await (await chamar('/api/solicitacoes-edicao?status=todos', { cookie: cookies.gerente })).json();
  if (pendencias.dados.find(p => p.id === pedidoId)?.status === 'pendente') {
    assert.equal((await chamar(`/api/solicitacoes-edicao/${pedidoId}/revisao`, { method:'POST', cookie:cookies.gerente, body:{decisao:'aprovar'} })).status,200);
  }
  const excluirFoto = await chamar(`/api/imoveis/${imovel.id}/fotos/${fotoLocal.id}`, { method: 'DELETE', cookie: cookies.corretor });
  assert.equal(excluirFoto.status, 200);
  assert.equal((await chamar(fotoLocal.url, { cookie: cookies.corretor })).status, 404);
  const principal = await chamar('/', { cookie: cookies.administrador });
  assert.equal(principal.status, 200); assert.match(await principal.text(), /Casa com jardim para teste/);
  for (const url of [`/imovel/${imovel.id}`, `/imovel/${imovel.id}/editar`, '/imovel/novo', '/usuarios/novo', '/solicitacoes-exclusao']) {
    assert.equal((await chamar(url, { cookie: cookies.administrador })).status, 200, url);
  }
  const detalhe = await (await chamar(`/imovel/${imovel.id}`, { cookie: cookies.corretor })).text();
  for (const texto of ['Churrasqueira', 'Churrasqueira', 'Suíte master', 'Residencial de teste']) assert.ok(detalhe.includes(texto), texto);
  const editar = await (await chamar(`/imovel/${imovel.id}/editar`, { cookie: cookies.corretor })).text();
  assert.match(editar, /Atributos do imóvel/);
  // A edição deve devolver a seleção persistida nos inputs, não só no payload RSC.
  assert.ok((editar.match(/type="checkbox"[^>]*checked=""/g) || []).length >= 3, 'Seleções devem aparecer marcadas ao reabrir a edição.');
  const incompatibilidade = await chamar(`/api/imoveis/${imovel.id}`, { cookie: cookies.corretor, method: 'PUT', body: { tipo_imovel: 'casa' } });
  assert.equal(incompatibilidade.status, 400);
  const corrigido = await chamar(`/api/imoveis/${imovel.id}`, { cookie: cookies.corretor, method: 'PUT', body: { em_condominio: false, caracteristicas: ['suite_master', 'churrasqueira_privativa'] } });
  assert.equal(corrigido.status, 200);
  const reaberto = await (await chamar(`/api/imoveis/${imovel.id}`, { cookie: cookies.corretor })).json();
  assert.equal(reaberto.dados.em_condominio, false);
  assert.deepEqual(reaberto.dados.caracteristicas.sort(), ['churrasqueira_privativa', 'suite_master']);
  const financeiro = await chamar('/', { cookie: cookies.financeiro });
  assert.equal(financeiro.status, 200); assert.ok(!(await financeiro.text()).includes('+ Novo Imóvel'));
  await verificarRedirecionamento(await chamar('/imovel/novo', { cookie: cookies.financeiro }), '/?aviso=sem-permissao');
  assert.equal((await chamar(`/api/imoveis/${imovel.id}`, { cookie: cookies.financeiro, method: 'PUT', body: { titulo: 'Proibido' } })).status, 403);
  assert.equal((await chamar(`/api/imoveis/${imovel.id}`, { cookie: cookies.corretor, method: 'PUT', body: { area_total: '', descricao: 'Descrição atualizada' } })).status, 200);
  const pedido = await chamar(`/api/imoveis/${imovel.id}/solicitacoes-exclusao`, { cookie: cookies.corretor, method: 'POST', body: { motivo: 'Teste de aprovação' } });
  assert.equal(pedido.status, 201); const idPedido = (await pedido.json()).dados.id;
  assert.equal((await chamar(`/api/solicitacoes-exclusao/${idPedido}/revisao`, { cookie: cookies.gerente, method: 'POST', body: { decisao: 'negar' } })).status, 200);
  const invalida = await chamar('/api/imoveis', { cookie: 'crm_sessao=invalida' });
  assert.equal(invalida.status, 401); assert.match(invalida.headers.get('set-cookie'), /Max-Age=0/i);
  const temporada = await chamar('/api/imoveis', { cookie: cookies.corretor, method: 'POST', body: { titulo: 'Temporada diária teste', tipo_imovel: 'casa', finalidade: 'temporada', valor_temporada: 275.50, valor_venda: 999999 } });
  assert.equal(temporada.status, 201);
  const idTemporada = (await temporada.json()).dados.id;
  const paginaTemporada = await (await chamar(`/imovel/${idTemporada}`, { cookie: cookies.financeiro })).text();
  assert.ok(paginaTemporada.includes('/diária'));
  assert.ok(paginaTemporada.includes('275,50'));
  assert.ok(!paginaTemporada.includes('Venda:'));
  const listaTemporada = await (await chamar('/?finalidade=temporada', { cookie: cookies.corretor })).text();
  assert.ok(listaTemporada.includes('Temporada diária teste'));
  assert.ok(!listaTemporada.includes('Casa com jardim para teste'));
  assert.equal((await chamar(`/api/imoveis/${idTemporada}`, { cookie: cookies.corretor, method: 'PUT', body: { finalidade: 'venda_aluguel_temporada', valor_aluguel: 2000 } })).status, 200);
  const editarTemporada = await (await chamar(`/imovel/${idTemporada}/editar`, { cookie: cookies.corretor })).text();
  assert.ok((editarTemporada.match(/type="checkbox"[^>]*checked=""/g) || []).length >= 3);
  assert.ok(editarTemporada.includes('value="275,50"'));
  const emailServico = require('../src/services/email');
  const configOriginal = emailServico.configurado, envioOriginal = emailServico.enviarRecuperacao;
  let tokenRecuperacao;
  try {
    emailServico.configurado = () => true;
    emailServico.enviarRecuperacao = async (endereco, token) => { assert.equal(endereco, 'corretor@teste.example'); tokenRecuperacao = token; };
    const pedidoSenha = await chamar('/api/esqueci-senha', { method: 'POST', body: { email: 'corretor@teste.example' } });
    assert.equal(pedidoSenha.status, 200);
    assert.ok(tokenRecuperacao); assert.ok(!(await pedidoSenha.text()).includes(tokenRecuperacao));
    const redefinida = await chamar('/api/redefinir-senha', { cookie: cookies.corretor, method: 'POST', body: { token: tokenRecuperacao, senha: 'Nova-senha-web-123' } });
    assert.equal(redefinida.status, 200); assert.match(redefinida.headers.get('set-cookie'), /Max-Age=0/i);
    assert.equal((await chamar('/api/me', { cookie: cookies.corretor })).status, 401);
    const novoLogin = await chamar('/api/login', { method: 'POST', body: { email: 'corretor@teste.example', senha: 'Nova-senha-web-123', aceite_legal: true, versao_legal: configLogin().versao } });
    assert.equal(novoLogin.status, 200); assert.match(novoLogin.headers.get('set-cookie'), /HttpOnly/i);
  } finally { emailServico.configurado = configOriginal; emailServico.enviarRecuperacao = envioOriginal; }
  const sair = await chamar('/api/logout', { cookie: cookies.administrador, method: 'POST' });
  assert.equal(sair.status, 200); assert.match(sair.headers.get('set-cookie'), /Max-Age=0/i);
  console.log('Smoke web aprovado: sessão, cookies, CSRF, páginas, permissões, características, temporada/diária/combinações/filtros, solicitação, revisão e logout.');
}

executar().catch(erro => { console.error(erro); if (logs) console.error(logs); process.exitCode = 1; }).finally(async () => {
  if (web && web.exitCode === null) { const encerrado = new Promise(resolve => web.once('exit', resolve)); web.kill(); await encerrado; }
  if (api) await new Promise(resolve => api.close(resolve));
  await pool.end();
  try {
    if (!/^crm_teste_[a-f0-9]{16}$/.test(schema)) throw new Error('Schema inválido');
    await admin.query(`DROP SCHEMA IF EXISTS ${schema} CASCADE`);
  } finally {
    await admin.end();
    if (path.dirname(pastaFotosTeste) !== path.resolve(os.tmpdir()) || !path.basename(pastaFotosTeste).startsWith('crm-web-fotos-')) throw new Error('Pasta de teste inválida');
    fs.rmSync(pastaFotosTeste, { recursive: true, force: true });
  }
});



