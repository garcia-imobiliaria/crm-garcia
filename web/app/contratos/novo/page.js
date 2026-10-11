import CabecalhoPainel from '@/app/components/CabecalhoPainel';
import ContratoEditor from '@/app/components/ContratoEditor';
import {buscarApi,exigirPerfil,obterUsuario} from '@/lib/api-server';

export default async function Pagina(){await exigirPerfil(['administrador','gerente','corretor']);const [config,opcoes,usuario]=await Promise.all([buscarApi('/contratos/configuracao'),buscarApi('/opcoes-cadastro'),obterUsuario()]);return <><CabecalhoPainel/><main><ContratoEditor config={config.dados} opcoes={opcoes} gestor={['administrador','gerente'].includes(usuario.perfil)} /></main></>;}
