'use client';
import {useState} from 'react';
import {enviarApi} from '@/lib/api-client';
const tipos={identidade:'RG / CNH',residencia:'Comprovante de residência',renda:'Comprovante de renda',outros:'Outros documentos'};
export default function DocumentosContato({contatoId,onRefresh=()=>{},editar=false}){
 const [docs,setDocs]=useState([]),[carregado,setCarregado]=useState(false),[busy,setBusy]=useState(false),[erro,setErro]=useState(''),[tipo,setTipo]=useState('identidade'),[arquivo,setArquivo]=useState(null);
 const url=`/contatos/${contatoId}/documentos`;
 async function carregar(){try{const j=await enviarApi(url,{method:'GET'});setDocs(j.dados);setCarregado(true);}catch(e){setErro(e.message);}}
 async function enviar(){if(!arquivo)return;setBusy(true);setErro('');try{
  if(arquivo.size>10485760)throw Error('O limite é 10 MB por arquivo.');
  const q=new URLSearchParams({tipo});
  const r=await fetch(`/api${url}?${q}`,{method:'POST',headers:{'Content-Type':arquivo.type,'X-File-Name':encodeURIComponent(arquivo.name)},body:arquivo});const j=await r.json();if(!r.ok)throw Error(j.mensagem||'Falha ao anexar.');setArquivo(null);await carregar();onRefresh();
 }catch(e){setErro(e.message);}finally{setBusy(false);}}
 async function remover(d){if(!window.confirm('Excluir este documento do cadastro? A exclusão não remove cópias já baixadas ou backups anteriores.'))return;setBusy(true);setErro('');try{await enviarApi(`${url}/${d.id}`,{method:'DELETE'});await carregar();onRefresh();}catch(e){setErro(e.message);}finally{setBusy(false);}}
 return <details className="crm-sheet crm-documents-collapsible" onToggle={e=>{if(e.currentTarget.open&&!carregado)carregar();}}><summary>Documentos <span>{carregado?`${docs.length} anexos`:'Consultar'} · ⌄</span></summary>
 {carregado&&!docs.length&&<p className="crm-muted">Nenhum documento anexado.</p>}
 <div className="crm-contact-document-cards">{docs.map(d=><article key={d.id}><strong>{tipos[d.tipo]}</strong><small title={d.nome}>{d.nome}</small><div className="crm-document-actions"><a href={`/api${url}/${d.id}?visualizar=1`} target="_blank" rel="noopener noreferrer">Visualizar ↗</a><a href={`/api${url}/${d.id}`} download>Baixar</a><button type="button" className="crm-text-button" disabled={busy} onClick={()=>remover(d)}>Excluir</button></div></article>)}</div>
 {editar&&<div className="crm-contact-document-form"><h3>Documentos</h3><label className="crm-field">Categoria<select value={tipo} onChange={e=>setTipo(e.target.value)}>{Object.entries(tipos).map(([v,n])=><option key={v} value={v}>{n}</option>)}</select></label><label className="crm-secondary crm-file-button">{arquivo?arquivo.name:'Adicionar Documento'}<input key={arquivo?'selecionado':'vazio'} type="file" accept="application/pdf,image/jpeg,image/png,image/webp" onChange={e=>setArquivo(e.target.files[0]||null)} disabled={busy}/></label><small>PDF, JPEG, PNG ou WebP · até 10 MB · máximo de 50 anexos</small><button type="button" className="crm-primary" onClick={enviar} disabled={busy||!arquivo}>{busy?'Processando…':'Anexar documento'}</button></div>}
 {erro&&<p role="alert" className="crm-notice">{erro}</p>}
 </details>;
}

