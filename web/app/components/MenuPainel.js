'use client';
import Link from 'next/link';
import Image from 'next/image';
import Sair from './Sair';
import { retornoCatalogo } from './VoltarImoveis';
import { useEffect, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
export default function MenuPainel({ usuario, perfil, pendentes, exclusoes }) {
  const pathname=usePathname();const [contratosAbertos,setContratosAbertos]=useState(false);const router=useRouter();
  useEffect(()=>{if(pathname!=='/'&&!pathname.startsWith('/imovel/')){try{sessionStorage.removeItem('crm-catalogo-retorno');}catch{}}},[pathname]);
  function navegar(e,href){if(href!=='/'){try{sessionStorage.removeItem('crm-catalogo-retorno');}catch{}return;}if(e.ctrlKey||e.metaKey||e.shiftKey||e.altKey)return;if(pathname.startsWith('/imovel/')){e.preventDefault();router.push(retornoCatalogo());}}
  const perfis={administrador:'Administrador',gerente:'Gerente',corretor:'Corretor',marketing:'Marketing',financeiro:'Financeiro'};
  const gestor=['administrador','gerente'].includes(perfil);
  const itens=[['/','Imóveis','M3 10l9-7 9 7v10H3z M9 20v-7h6v7'],...(['administrador','gerente','corretor'].includes(perfil)?[
    ['/contatos','Contatos','M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2 M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8'],
    ['/contratos','Contratos','M5 3h10l4 4v14H5z M9 11h6 M9 15h6'],
    ['/arquivo','Arquivo','M3 6h18v15H3z M3 3h18v3 M9 11h6'],
    [gestor?'/administracao':'/solicitacoes',gestor?perfis[perfil]:'Minhas solicitações','M4 5h16v14H4z M8 9h8 M8 13h5']]:[]),
    ...(gestor?[['/integracoes/grupo-olx','Grupo OLX','M4 4h6v6H4z M14 14h6v6h-6z M14 4h6v6h-6z M4 14h6v6H4z']]:[])];
  return <aside className="crm-sidebar">
    <Link href="/" onClick={e=>navegar(e,'/')} className="crm-brand" aria-label="Garcia — início"><span className="crm-brand-logo"><Image src="/garcia-logo-simples.png" width={96} height={54} alt="Garcia" /></span><span>Garcia<small>GESTÃO IMOBILIÁRIA</small></span></Link>
    <div className="crm-sidebar-profile"><span className="crm-avatar">{usuario.nome.slice(0,2).toUpperCase()}</span><div><strong>{usuario.nome}</strong><small>{perfis[perfil]}</small></div></div>
    <p className="crm-menu-label">ESPAÇO DE TRABALHO</p>
    <nav aria-label="Navegação principal">{itens.map(([href,label,d])=>{
      const ativo=href==='/' ? pathname==='/'||pathname.startsWith('/imovel/') : pathname.startsWith(href)||(href==='/administracao'&&(/^\/solicitacoes-/.test(pathname)||pathname.startsWith('/usuarios/')));
      const quantidade=['/administracao','/solicitacoes'].includes(href)?pendentes+exclusoes:0;
      if(href==='/contratos')return <div key={href} className="crm-menu-contracts"><div><Link href={href} className={ativo?'ativo':''}><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true"><path d={d}/></svg>{label}</Link><button aria-label="Expandir contratos" aria-expanded={contratosAbertos} onClick={()=>setContratosAbertos(v=>!v)}>{contratosAbertos?'⌃':'⌄'}</button></div>{contratosAbertos&&<ul>{[['venda','Venda'],['locacao','Locação'],['temporada','Temporada']].map(([v,n])=><li key={v}><Link href={'/contratos?modalidade='+v}>{n}</Link></li>)}</ul>}</div>;return <Link key={href} href={href} onClick={e=>navegar(e,href)} aria-current={ativo?'page':undefined} className={ativo?'ativo':''}><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={d}/></svg>{label}{quantidade>0&&<span className="crm-count">{quantidade}</span>}</Link>;
    })}</nav>
    <div className="crm-sidebar-footer"><Link href="/site" target="_blank">Abrir site público ↗</Link><span className="crm-dot"/> Ambiente local<Sair/></div>
  </aside>;
}
