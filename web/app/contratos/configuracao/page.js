import CabecalhoPainel from '@/app/components/CabecalhoPainel';
import ConfiguracaoContrato from '@/app/components/ConfiguracaoContrato';
import {buscarApi,exigirPerfil} from '@/lib/api-server';
export default async function Pagina({searchParams}){const q=await searchParams;await exigirPerfil(['administrador','gerente']);const r=await buscarApi('/contratos/configuracao');return <><CabecalhoPainel/><main><ConfiguracaoContrato modalidade={q.modalidade} inicial={r.dados}/></main></>;}
