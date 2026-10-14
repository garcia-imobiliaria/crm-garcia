import { cookies } from 'next/headers';
import { API_URL, COOKIE_SESSAO } from '@/lib/api-server';

export const runtime = 'nodejs';
const uuid = '[0-9a-fA-F-]{36}';
const rotas = [
 ['GET',/^contratos\/modelo-base$/],
 ...['GET','PUT'].map(m=>[m,/^contratos\/configuracao$/]),
 ['GET',new RegExp(`^contatos/${uuid}/conjuges$`)],
 ...['GET','POST'].map(m=>[m,/^contratos$/]),
 ...['GET','PUT','DELETE'].map(m=>[m,new RegExp(`^contratos/${uuid}$`)]),
 ['GET',new RegExp(`^contratos/${uuid}/baixar/(pdf|docx)$`)],
 ['POST',new RegExp(`^contratos/${uuid}/documentos$`)],
 ['GET',new RegExp(`^contratos/${uuid}/documentos/${uuid}$`)],

 ['POST', /^enderecos\/sugestoes$/],
  ...['GET','POST'].map(m=>[m,new RegExp(`^contatos/${uuid}/documentos$`)]),
  ...['GET','DELETE'].map(m=>[m,new RegExp(`^contatos/${uuid}/documentos/${uuid}$`)]),
  ['POST', /^geocodificacao$/], ...['GET','PUT','DELETE'].map(m=>[m,new RegExp(`^contatos/${uuid}/foto$`)]),
  ['GET', /^contatos-acessos$/], ['GET', /^contatos$/], ['GET',new RegExp(`^contatos/${uuid}$`)],
  ['POST',new RegExp(`^contatos/${uuid}/(historico|vinculos|relacoes)$`)],
  ['POST',new RegExp(`^arquivo/${uuid}/reabrir$`)],
  ['GET', /^integracoes\/grupo-olx$/],
  ['PUT', new RegExp(`^contatos/${uuid}$`)],
  ['PUT', new RegExp(`^imoveis/${uuid}/fotos/${uuid}$`)],
  ['POST', new RegExp(`^imoveis/${uuid}/fotos/remover$`)],
  ['POST', new RegExp(`^imoveis/${uuid}/fechamento$`)],
  ['GET', /^login\/config$/],
  ['POST', /^esqueci-senha$/], ['POST', /^redefinir-senha$/],
  ['POST', /^login$/], ['POST', /^logout$/], ['GET', /^me$/], ['POST', /^usuarios$/],
  ['GET', /^opcoes-cadastro$/], ['POST', /^contatos$/], ['GET', /^arquivo$/], ['POST', /^arquivo$/],
  ...['GET','PUT'].map(m=>[m,new RegExp(`^arquivo/${uuid}$`)]),
  ['POST',new RegExp(`^imoveis/${uuid}/documentos$`)],
  ...['GET','DELETE'].map(m=>[m,new RegExp(`^documentos/${uuid}$`)]),
  ['GET', /^imoveis$/], ['POST', /^imoveis$/],
  ['GET', /^caracteristicas$/],
  ['GET', /^solicitacoes-edicao$/], ['POST', new RegExp(`^solicitacoes-edicao/${uuid}/revisao$`)],
  ['GET', /^arquivos\/[0-9a-f-]{36}\.(jpg|png|webp)$/],
  ['POST', new RegExp(`^imoveis/${uuid}/fotos$`)],
  ['PUT', new RegExp(`^imoveis/${uuid}/fotos/ordem$`)],
  ['DELETE', new RegExp(`^imoveis/${uuid}/fotos/${uuid}$`)],
  ...['GET', 'PUT', 'DELETE'].map(m => [m, new RegExp(`^imoveis/${uuid}$`)]),
  ['POST', new RegExp(`^imoveis/${uuid}/solicitacoes-exclusao$`)],
  ['GET', /^solicitacoes-exclusao$/], ['POST', new RegExp(`^solicitacoes-exclusao/${uuid}/revisao$`)],
];
const json = (dados, status = 200) => Response.json(dados, { status, headers: { 'Cache-Control': 'no-store' } });
const opcoesCookie = () => ({ httpOnly: true, sameSite: 'strict', secure: process.env.SESSION_COOKIE_SECURE === 'true' || (process.env.NODE_ENV === 'production' && process.env.SESSION_COOKIE_SECURE !== 'false'), path: '/' });

async function encaminhar(request, { params }) {
  const { path } = await params;
  const caminho = path.join('/');
  if (!rotas.some(([metodo, regex]) => metodo === request.method && regex.test(caminho))) return json({ sucesso: false, mensagem: 'Rota não encontrada.' }, 404);
  if (request.method !== 'GET') {
    const origem = process.env.APP_ORIGIN || new URL(request.url).origin;
    if (request.headers.get('origin') !== origem) return json({ sucesso: false, mensagem: 'Origem da requisição inválida.' }, 403);
  }
  const jar = await cookies();
  if (caminho === 'logout') {
    jar.set(COOKIE_SESSAO, '', { ...opcoesCookie(), maxAge: 0 });
    return json({ sucesso: true });
  }
  const token = jar.get(COOKIE_SESSAO)?.value;
  if (!['login', 'login/config', 'esqueci-senha', 'redefinir-senha'].includes(caminho) && !token) return json({ sucesso: false, mensagem: 'Faça login para continuar.' }, 401);
  let body;
  let contentType = 'application/json';
  if (['POST', 'PUT'].includes(request.method) || request.method==='DELETE' && /^contratos\//.test(caminho)) {
    const documento = request.method === 'POST' && caminho.endsWith('/documentos');
    const upload = (request.method === 'PUT' && caminho.endsWith('/foto')) || request.method === 'POST' && (caminho.endsWith('/fotos') || documento);
    contentType = request.headers.get('content-type')?.toLowerCase().split(';')[0] || '';
    const formatosDocumento=caminho.startsWith('contratos/')?['application/pdf','application/vnd.openxmlformats-officedocument.wordprocessingml.document']:caminho.startsWith('contatos/')?['application/pdf','image/jpeg','image/png','image/webp']:['application/pdf'];
    if (upload ? !(documento ? formatosDocumento : ['image/jpeg', 'image/png', 'image/webp']).includes(contentType) : contentType !== 'application/json') return json({ sucesso: false, mensagem: upload ? 'Formato de arquivo não permitido.' : 'Envie JSON.' }, 415);
    const limite = (upload ? 10 : 1) * 1024 * 1024;
    if (Number(request.headers.get('content-length')) > limite) return json({ sucesso: false, mensagem: 'Requisição muito grande.' }, 413);
    // Limita durante a leitura, inclusive quando não há Content-Length.
    const partes = [];
    let tamanho = 0;
    if (request.body) {
      const leitor = request.body.getReader();
      try {
        while (true) {
          const { done, value } = await leitor.read();
          if (done) break;
          tamanho += value.byteLength;
          if (tamanho > limite) { await leitor.cancel(); return json({ sucesso: false, mensagem: 'Requisição muito grande.' }, 413); }
          partes.push(value);
        }
      } catch { return json({ sucesso: false, mensagem: 'Envio interrompido. Tente novamente.' }, 400); }
      finally { leitor.releaseLock(); }
    }
    body = Buffer.concat(partes, tamanho);
  }
  try {
    // A primeira conversão local pelo Word leva mais tempo que uma consulta comum.
    const pdfContrato = request.method === 'GET' && caminho.startsWith('contratos/') && (caminho.endsWith('/baixar/pdf') || caminho.includes('/documentos/') && new URL(request.url).searchParams.get('formato') === 'pdf');
    const resposta = await fetch(`${API_URL}/api/${caminho}${new URL(request.url).search}`, {
      method: request.method,
      headers: { 'Content-Type': contentType, 'X-File-Name':request.headers.get('x-file-name')||'Documento.pdf', ...(token && caminho !== 'login' ? { Authorization: `Bearer ${token}` } : {}) },
      body, cache: 'no-store', signal: AbortSignal.timeout(pdfContrato ? 180000 : 20000), redirect: 'error',
    });
    if (resposta.status === 204) return new Response(null, { status: 204, headers: { 'Cache-Control': 'no-store' } });
    if (((caminho.startsWith('contratos/')&&(caminho.includes('/baixar/')||caminho.includes('/documentos/')||caminho==='contratos/modelo-base')) || new RegExp(`^contatos/${uuid}/foto$`).test(caminho) || caminho.startsWith('arquivos/') || caminho.startsWith('documentos/') || new RegExp(`^contatos/${uuid}/documentos/${uuid}$`).test(caminho)) && resposta.ok && request.method === 'GET') return new Response(resposta.body, { status: 200, headers: { 'Content-Type': resposta.headers.get('content-type'), ...(resposta.headers.get('content-disposition')?{'Content-Disposition':resposta.headers.get('content-disposition')}:{}), 'Cache-Control':'no-store', 'X-Content-Type-Options':'nosniff', 'Content-Security-Policy':"default-src 'none'; sandbox" } });
    const dados = await resposta.json();
    if (caminho === 'redefinir-senha' && resposta.ok) jar.set(COOKIE_SESSAO, '', { ...opcoesCookie(), maxAge: 0 });
    if (resposta.status === 401) jar.set(COOKIE_SESSAO, '', { ...opcoesCookie(), maxAge: 0 });
    if (caminho === 'login' && resposta.ok && dados.token) {
      jar.set(COOKIE_SESSAO, dados.token, { ...opcoesCookie(), maxAge: 8 * 60 * 60 });
      return json({ sucesso: true, usuario: dados.usuario });
    }
    const retorno = json(dados, resposta.status);
    if (resposta.headers.has('retry-after')) retorno.headers.set('Retry-After', resposta.headers.get('retry-after'));
    return retorno;
  } catch { return json({ sucesso: false, mensagem: 'A API está indisponível. Tente novamente em instantes.' }, 503); }
}
export { encaminhar as GET, encaminhar as POST, encaminhar as PUT, encaminhar as DELETE };
