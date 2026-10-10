const transacao=require('../db/transacao');
async function excluirVencidos(){return transacao(async c=>{
 if(!(await c.query('SELECT pg_try_advisory_xact_lock(74192045) ok')).rows[0].ok)return 0;
 // Serializa a exclusão com novas associações, inclusive vínculos legados.
 await c.query('LOCK TABLE contato_imoveis, imovel_proprietarios, imoveis IN SHARE MODE');
 const r=await c.query("DELETE FROM contato_documentos WHERE sem_vinculo_desde<=now()-interval '45 days' AND NOT contato_tem_vinculo(contato_id) RETURNING id,contato_id");
 for(const d of r.rows)await c.query('INSERT INTO contato_historico(contato_id,texto) VALUES($1,$2)',[d.contato_id,`Documento excluído automaticamente após 45 dias sem vínculo: ${d.id}`]);
 return r.rowCount;
});}
function iniciar(){let rodando=false;const executar=async()=>{if(rodando)return;rodando=true;try{await excluirVencidos();}catch(e){console.error('Falha na retenção de documentos:',e.code||e.name);}finally{rodando=false;}};executar();const timer=setInterval(executar,60*60*1000);timer.unref();return ()=>clearInterval(timer);}
module.exports={excluirVencidos,iniciar};
