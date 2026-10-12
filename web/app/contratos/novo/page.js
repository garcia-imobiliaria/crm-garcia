import ContratoExternoEditor from '@/app/components/ContratoExternoEditor';
import CabecalhoPainel from '@/app/components/CabecalhoPainel';
import ContratoEditor from '@/app/components/ContratoEditor';
import {buscarApi,exigirPerfil,obterUsuario} from '@/lib/api-server';

export default async function Pagina({searchParams}){const q=await searchParams,modalidade=["venda","temporada"].includes(q.modalidade)?q.modalidade:"locacao";await exigirPerfil(['administrador','gerente','corretor']);const [config,opcoes,usuario]=await Promise.all([buscarApi('/contratos/configuracao'),buscarApi('/opcoes-cadastro'),obterUsuario()]);return <><CabecalhoPainel/><main><>{q.externo==='1'||modalidade!=='locacao'?<ContratoExternoEditor gerarVenda={modalidade==='venda'&&q.externo!=='1'} modalidade={modalidade} opcoes={opcoes} gestor={['administrador','gerente'].includes(usuario.perfil)}/>:<ContratoEditor config={config.dados} opcoes={opcoes} gestor={['administrador','gerente'].includes(usuario.perfil)} />}</></main></>;}
