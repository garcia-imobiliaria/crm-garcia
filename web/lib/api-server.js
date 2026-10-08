import 'server-only';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { cache } from 'react';

export const COOKIE_SESSAO = 'crm_sessao';
export const API_URL = (process.env.API_URL || 'http://localhost:3000').replace(/\/$/, '');

export async function buscarApi(caminho, { aceitarFiltrosInvalidos = false } = {}) {
  const token = (await cookies()).get(COOKIE_SESSAO)?.value;
  if (!token) redirect('/login');
  let resposta;
  try {
    resposta = await fetch(`${API_URL}/api${caminho}`, {
      headers: { Authorization: `Bearer ${token}` }, cache: 'no-store', signal: AbortSignal.timeout(20000),
    });
  } catch { throw new Error('Não foi possível conectar à API. Tente novamente em instantes.'); }
  if (resposta.status === 401) redirect('/login');
  if (resposta.status === 404) return null;
  if (resposta.status === 400 && aceitarFiltrosInvalidos) return resposta.json();
  if (!resposta.ok) throw new Error('Não foi possível carregar os dados. Tente novamente em instantes.');
  return resposta.json();
}

export const obterUsuario = cache(async () => (await buscarApi('/me')).dados);
export async function exigirPerfil(perfis) {
  const usuario = await obterUsuario();
  if (!perfis.includes(usuario.perfil)) redirect('/?aviso=sem-permissao');
  return usuario;
}
