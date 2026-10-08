const { readdirSync } = require('node:fs');
const { join } = require('node:path');
const { spawnSync } = require('node:child_process');
function verificar(pasta) {
  for (const item of readdirSync(pasta, { withFileTypes: true })) {
    if (item.name === 'node_modules') continue;
    const caminho = join(pasta, item.name);
    if (item.isDirectory()) verificar(caminho);
    else if (item.name.endsWith('.js')) {
      const resultado = spawnSync(process.execPath, ['--check', caminho], { encoding: 'utf8' });
      if (resultado.status !== 0) { console.error(resultado.stderr || resultado.error); process.exitCode = 1; }
    }
  }
}
verificar(join(__dirname, '..'));
if (!process.exitCode) console.log('Sintaxe JavaScript da API válida.');
