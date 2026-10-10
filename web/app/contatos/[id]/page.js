import {notFound} from 'next/navigation';
import CabecalhoPainel from '@/app/components/CabecalhoPainel';
import FichaContato from '@/app/components/FichaContato';
import {buscarApi,exigirPerfil} from '@/lib/api-server';
export default async function Contato({params,searchParams}){await exigirPerfil(['administrador','gerente','corretor']);const {id}=await params;if(!/^[a-f0-9-]{36}$/i.test(id))notFound();const [r,opcoes]=await Promise.all([buscarApi(`/contatos/${id}`),buscarApi('/opcoes-cadastro')]);if(!r)notFound();return <><CabecalhoPainel/><main><FichaContato key={r.dados.atualizado_em} iniciarEdicao={(await searchParams).editar==='1'} contato={r.dados} opcoes={opcoes.imoveis}/></main></>;}
