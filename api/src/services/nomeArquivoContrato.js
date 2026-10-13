module.exports=function nomeArquivo(titulo,extensao){
 const nome=String(titulo||'Contrato').normalize('NFC').replace(/[<>:"/\\|?*\x00-\x1f\x7f]/g,' ').replace(/\s+/g,' ').trim().replace(/\.(pdf|docx)$/i,'').replace(/[. ]+$/,'').slice(0,150).trim()||'Contrato';
 return nome+'.'+extensao;
};
