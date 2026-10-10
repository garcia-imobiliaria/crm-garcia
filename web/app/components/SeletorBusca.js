'use client';
import {useEffect,useId,useRef,useState} from 'react';
export default function SeletorBusca({label,valor,opcoes,onChange,compacto=false,icone,placeholder='Pesquisar…'}){
 const [aberto,setAberto]=useState(false),[busca,setBusca]=useState(''),[ativo,setAtivo]=useState(0);const root=useRef(null),id=useId();
 useEffect(()=>{if(!aberto)return;const fechar=e=>{if(!root.current?.contains(e.target))setAberto(false);};document.addEventListener('pointerdown',fechar);return()=>document.removeEventListener('pointerdown',fechar);},[aberto]);
 const normalizar=s=>s.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
 const lista=opcoes.filter(o=>normalizar(o.label).includes(normalizar(busca)));
 const escolher=o=>{onChange(o.value);setAberto(false);setBusca('');setAtivo(0);};
 return <div ref={root} className={'crm-search-select '+(compacto?'crm-country-picker':'')} onKeyDown={e=>{if(e.key==='Escape')setAberto(false);if(e.key==='ArrowDown'){e.preventDefault();setAtivo(a=>Math.min(a+1,lista.length-1));}if(e.key==='ArrowUp'){e.preventDefault();setAtivo(a=>Math.max(a-1,0));}if(e.key==='Enter'&&aberto&&lista[ativo]){e.preventDefault();escolher(lista[ativo]);}}}>{!compacto&&<span className="crm-select-label">{label}</span>}<button type="button" aria-label={label} aria-expanded={aberto} aria-controls={id} aria-haspopup="listbox" onClick={()=>{setAberto(a=>!a);setBusca('');setAtivo(0);}}>{icone||opcoes.find(o=>o.value===valor)?.label||valor||'Selecione'}<span aria-hidden="true">⌄</span></button>{aberto&&<div className="crm-select-popup"><input autoFocus role="combobox" aria-label={'Pesquisar '+label} aria-autocomplete="list" aria-expanded="true" aria-controls={id} aria-activedescendant={lista[ativo]?id+'-'+ativo:undefined} value={busca} placeholder={placeholder} onChange={e=>{setBusca(e.target.value);setAtivo(0);}}/><ul role="listbox" id={id}>{lista.map((o,i)=><li role="option" aria-selected={i===ativo} id={id+'-'+i} key={o.value}><button type="button" onClick={()=>escolher(o)}>{o.icone}{o.label}</button></li>)}</ul>{!lista.length&&<p>Nenhuma opção encontrada.</p>}</div>}</div>;
}

