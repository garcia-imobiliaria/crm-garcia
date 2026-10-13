'use client';
import {useEffect,useState} from 'react';
import Link from 'next/link';
export default function ContratoPdfAbrir({src}){
 const [erro,setErro]=useState(''),[tentativa,setTentativa]=useState(0);
 useEffect(()=>{
  const ac=new AbortController();let vivo=true;const timer=setTimeout(()=>ac.abort(),150000);
  (async()=>{try{
   const r=await fetch(src,{signal:ac.signal});
   if(!r.ok){const j=await r.json();throw Error(j.mensagem||'Não foi possível gerar o PDF.');}
   if(!r.headers.get('content-type')?.includes('application/pdf'))throw Error('A resposta recebida não é um PDF.');
   const url=URL.createObjectURL(await r.blob());
   if(!vivo){URL.revokeObjectURL(url);return;}
   window.location.replace(url);
  }catch(e){if(vivo)setErro(e.name==='AbortError'?'A geração demorou mais que o esperado. O contrato está salvo; tente abrir o PDF novamente.':e.message);}finally{clearTimeout(timer);}})();
  return()=>{vivo=false;clearTimeout(timer);ac.abort();};
 },[src,tentativa]);
 return <main className="crm-sheet"><h1>{erro?'Não foi possível abrir o PDF':'Preparando o PDF'}</h1>{erro?<><p role="alert">{erro}</p><button className="crm-primary" onClick={()=>{setErro('');setTentativa(v=>v+1);}}>Tentar novamente</button></>:<p role="status">O contrato foi salvo. O PDF será aberto nesta aba assim que estiver pronto.</p>}<p><Link href="/contratos">Voltar aos contratos</Link></p></main>;
}
