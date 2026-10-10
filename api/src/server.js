require('dotenv').config();
if (Buffer.byteLength(process.env.JWT_SECRET || '') < 32) {
  throw new Error('Configure JWT_SECRET com pelo menos 32 bytes antes de iniciar a API.');
}
const app = require('./app');
const pool = require('./db/pool');
const PORT = process.env.PORT || 3000;
const pararRetencao=require('./services/retencaoDocumentosContatos').iniciar();
const server = app.listen(PORT, () => {
  console.log(`API do CRM Imobiliário rodando na porta ${PORT}`);
});
function encerrar() {
  pararRetencao();
  server.close(async () => { await pool.end(); });
}
process.on('SIGTERM', encerrar);
process.on('SIGINT', encerrar);
