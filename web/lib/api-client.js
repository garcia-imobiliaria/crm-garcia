'use client';
export async function enviarApi(caminho, { method = 'POST', body, timeout = 30000 } = {}) {
  const resposta = await fetch(`/api${caminho}`, {
    method, signal: AbortSignal.timeout(timeout), headers: { 'Content-Type': 'application/json' },
    ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
  });
  if (resposta.status === 401) {
    // Limpa o cache de navegação inteiro quando uma sessão expira.
    // eslint-disable-next-line @next/next/no-location-assign-relative-destination
    window.location.assign('/login');
    throw new Error('Sua sessão expirou. Entre novamente.');
  }
  if (resposta.status === 204) return null;
  const resultado = await resposta.json();
  if (!resposta.ok || !resultado.sucesso) throw Object.assign(new Error(resultado.erros?.join(' ') || resultado.mensagem || 'Não foi possível concluir a operação.'),{campos:resultado.campos});
  return resultado;
}
