import ContratoExternoEditor from '@/app/components/ContratoExternoEditor';
import CabecalhoPainel from '@/app/components/CabecalhoPainel';
import ContratoEditor from '@/app/components/ContratoEditor';
import {buscarApi,exigirPerfil,obterUsuario} from '@/lib/api-server';
import {notFound} from 'next/navigation';
export default async function Pagina({params}){await exigirPerfil(['administrador','gerente','corretor']);const {id}=await params;if(!/^[0-9a-f-]{36}$/i.test(id))notFound();const [config,opcoes,usuario,r]=await Promise.all([buscarApi('/contratos/configuracao'),buscarApi('/opcoes-cadastro'),obterUsuario(),buscarApi('/contratos/'+id)]);if(!r)notFound();return <><CabecalhoPainel/><main>{r.dados.dados.externo||r.dados.dados.modalidade==='venda'?<ContratoExternoEditor inicial={r.dados} modalidade={r.dados.dados.modalidade} opcoes={opcoes} gestor={['administrador','gerente'].includes(usuario.perfil)}/>:<ContratoEditor config={config.dados} opcoes={opcoes} gestor={['administrador','gerente'].includes(usuario.perfil)} inicial={r.dados}/>}</main></>;}
