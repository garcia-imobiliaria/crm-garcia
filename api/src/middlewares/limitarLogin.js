// Limite local ao processo; em múltiplas instâncias, configurar também no proxy.
function criarLimitador({ max = 20, janela = 15 * 60 * 1000, agora = Date.now } = {}) {
  const tentativas = new Map();
  return (req, res, next) => {
    const tempo = agora();
    for (const [chave, item] of tentativas) if (item.ate <= tempo) tentativas.delete(chave);
    const chave = req.ip;
    const item = tentativas.get(chave) || { total: 0, ate: tempo + janela };
    if (item.total >= max) {
      res.set('Retry-After', String(Math.ceil((item.ate - tempo) / 1000)));
      return res.status(429).json({ sucesso: false, mensagem: 'Muitas tentativas de login. Aguarde alguns minutos.' });
    }
    item.total++;
    tentativas.set(chave, item);
    next();
  };
}
module.exports = criarLimitador;
