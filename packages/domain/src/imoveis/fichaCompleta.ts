import * as acesso from "../acesso/acessoImoveis";
import * as acessos from "../acessos/servico";

import { documentosAplicaveis, qualidade } from "./qualidadeImovel";
import * as repositorio from "./repositorio";

import type { PropertyAccesses } from "@crm/shared";

import type { Conexao } from "../comum/conexao";
import type { Imovel, Usuario } from "../comum/tipos";

import type { Comparacao } from "./repositorio";

interface Nomeado {
	id: string;
	nome: string;
}

/** Imóvel enriquecido com o que a ficha completa exibe; `completar` preenche os campos opcionais. */
export interface FichaImovel extends Imovel {
	proprietarios: (Nomeado & { percentual?: string | null })[];
	historico?: { campos: unknown; criado_em: Date }[];
	responsaveis?: { captador: string | null; corretor: string | null };
	fechamentos?: Awaited<ReturnType<typeof repositorio.fechamentosDoImovel>>;
	qualidade?: ReturnType<typeof qualidade>;
	qualidade_documental?: { percentual: number; aplicaveis: string[] };
	documentos?: { id: string; tipo: string; nome: string; criado_em: Date }[];
	acesso_documentos?: boolean;
	pode_baixar_contrato?: boolean;
	valor_referencia_venda?: string | null;
	comparacoes?: Record<string, Comparacao>;
	acessos?: PropertyAccesses;
}

/**
 * Acrescenta ao imóvel responsáveis, fechamentos, documentos, qualidade e comparações de preço.
 * Dados privados (contatos responsáveis, fechamentos, documentos) só para a gestão e o corretor
 * responsável.
 *
 * @param conexao - Conexão.
 * @param imovel - Ficha a completar; alterada no lugar.
 * @param usuario - Usuário que lê a ficha.
 * @param fotos - Galeria do imóvel.
 * @param caracteristicas - Códigos das características do imóvel.
 */
async function completar(
	{ banco, executor }: Conexao,
	imovel: FichaImovel,
	usuario: Usuario,
	fotos: unknown[],
	caracteristicas: string[],
): Promise<void> {
	const complementos = imovel.dados_complementares;
	const privado =
		acesso.gestao(usuario) || (usuario.perfil === "corretor" && usuario.id === imovel.criado_por);
	const idsUsuarios = [complementos.captador_id, complementos.corretor_id].filter(
		(id): id is string => Boolean(id),
	);
	const idsContatos = [complementos.captador_contato_id, ...(complementos.corretores ?? [])].filter(
		(id): id is string => Boolean(id),
	);
	const [responsaveis, contatosResponsaveis, fechamentos, temProprietario, documentos, realizado] =
		await Promise.all([
			repositorio.nomesDeUsuarios(banco, idsUsuarios),
			privado ? repositorio.contatosVisiveisEntre(banco, idsContatos, usuario) : [],
			privado ? repositorio.fechamentosDoImovel(banco, imovel.id) : [],
			repositorio.temProprietario(banco, imovel.id),
			repositorio.documentosDoImovel(banco, imovel.id),
			repositorio.valorVendaRealizado(banco, imovel.id),
		]);
	const nomeDe = (lista: Nomeado[], id: string | null | undefined) =>
		lista.find((item) => item.id === id)?.nome;
	imovel.responsaveis = {
		captador:
			(privado && nomeDe(contatosResponsaveis, complementos.captador_contato_id)) ||
			nomeDe(responsaveis, complementos.captador_id) ||
			null,
		corretor:
			(privado &&
				(complementos.corretores ?? [])
					.map((id) => nomeDe(contatosResponsaveis, id))
					.filter(Boolean)
					.join(", ")) ||
			nomeDe(responsaveis, complementos.corretor_id) ||
			null,
	};
	imovel.fechamentos = fechamentos;
	imovel.qualidade = qualidade({
		...imovel,
		proprietarios: temProprietario ? [{}] : imovel.proprietarios,
		fotos,
		caracteristicas,
	});
	const aplicaveis = documentosAplicaveis(imovel);
	imovel.qualidade_documental = {
		percentual: Math.round(
			(aplicaveis.filter((tipo) => documentos.some((documento) => documento.tipo === tipo)).length /
				aplicaveis.length) *
				100,
		),
		aplicaveis,
	};
	imovel.documentos = privado ? documentos : [];
	imovel.acesso_documentos = privado;
	imovel.pode_baixar_contrato = acesso.gestao(usuario);
	imovel.valor_referencia_venda = realizado;
	imovel.comparacoes = await repositorio.comparacoesDeMercado(executor, imovel, usuario);
	imovel.acessos = await acessos.doImovel(executor, imovel.id);
}
export { completar };
