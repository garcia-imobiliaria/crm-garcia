const pool = require('./pool');
module.exports = async function transacao(executar) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const resultado = await executar(client);
    await client.query('COMMIT');
    return resultado;
  } catch (erro) {
    try { await client.query('ROLLBACK'); } catch { /* Mantém o erro original. */ }
    throw erro;
  } finally { client.release(); }
};
