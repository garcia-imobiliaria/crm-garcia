import Form from "next/form";
import Link from "next/link";
import { cache, Suspense } from "react";

import { contactListResponse } from "@crm/shared";

import ContatosPainel from "@/app/components/ContatosPainel";
import EsqueletoContatos from "@/app/components/EsqueletoContatos";
import { buscarApiObrigatoria, exigirPerfil } from "@/lib/api-server";

import type { ParametrosBusca } from "@/lib/tipos";

const tipos: Record<string, string> = {
	lead: "Leads",
	proprietario: "Proprietários",
	inquilino: "Inquilinos",
	recentes: "Recentes · 30 dias",
	comprador: "Compradores",
	fiador: "Fiadores",
	corretor: "Corretores",
	captador: "Captadores",
	duplicados: "Dados repetidos",
};

/** What the address asks for, already validated. */
interface Filtros {
	busca: string;
	tipo: string;
	page: number;
}

/**
 * Query string of a page of the list, for the API and for the links.
 *
 * @param filtros - Search, role and page.
 *
 * @returns The query string, without `?`.
 */
function consultaDe({ busca, tipo, page }: Filtros): string {
	return new URLSearchParams({ busca, tipo, page: String(page) }).toString();
}

/** Reads the list once per request: the count and the cards wait for it separately. */
const carregarContatos = cache((consulta: string) =>
	buscarApiObrigatoria(`/contatos?${consulta}`, contactListResponse),
);

/**
 * Line under the heading with how many contacts were found.
 *
 * @param props - Component props.
 * @param props.consulta - Query string of the list.
 *
 * @returns The rendered element.
 */
async function TotalDeContatos({ consulta }: { consulta: string }) {
	const { total } = await carregarContatos(consulta);
	return <p>{total} contato(s) no seu acesso.</p>;
}

/**
 * Cards of one page of the list, the empty state and the links to the other pages.
 *
 * @param props - Component props.
 * @param props.filtros - Search, role and page.
 *
 * @returns The rendered element.
 */
async function ListaDeContatos({ filtros }: { filtros: Filtros }) {
	const { page } = filtros;
	const resposta = await carregarContatos(consultaDe(filtros));
	const pagina = (numero: number) => `/contatos?${consultaDe({ ...filtros, page: numero })}`;
	return (
		<>
			<ContatosPainel contatos={resposta.dados} />
			{!resposta.total && (
				<div className="crm-empty">
					<h2>Nenhum contato encontrado</h2>
					<p>Altere os filtros ou cadastre um novo contato.</p>
				</div>
			)}
			{resposta.total_paginas > 1 && (
				<nav className="crm-contact-pagination" aria-label="Páginas de contatos">
					{page > 1 && (
						<Link className="crm-secondary" href={pagina(page - 1)}>
							Anterior
						</Link>
					)}
					<span>
						Página {page} de {resposta.total_paginas}
					</span>
					{page < resposta.total_paginas && (
						<Link className="crm-secondary" href={pagina(page + 1)}>
							Próxima
						</Link>
					)}
				</nav>
			)}
		</>
	);
}

/**
 * Contact list with search, role filter and pages; the chosen contact opens beside the list. The
 * role is checked before anything is sent; then the heading and the filters show at once and only
 * the count and the cards wait for the API. Their `key` brings the outline back when the filter or
 * the page changes, instead of keeping the previous contacts on screen.
 *
 * @param props - Page props.
 * @param props.searchParams - Query string of the request.
 *
 * @returns The page.
 */
export default async function Contatos({
	searchParams,
}: {
	searchParams: Promise<ParametrosBusca>;
}) {
	await exigirPerfil(["administrador", "gerente", "corretor"]);
	const parametros = await searchParams;
	const busca = typeof parametros.busca === "string" ? parametros.busca.slice(0, 150) : "",
		tipo = typeof parametros.tipo === "string" && tipos[parametros.tipo] ? parametros.tipo : "",
		page =
			typeof parametros.page === "string" && /^\d+$/.test(parametros.page) ?
				Number(parametros.page)
			:	1;
	const filtros = { busca, tipo, page };
	const consulta = consultaDe(filtros);
	return (
		<main>
			<div className="crm-page-heading">
				<div>
					<p className="crm-eyebrow">RELACIONAMENTOS</p>
					<h1>Contatos</h1>
					<Suspense
						key={consulta}
						fallback={
							<p className="flow-root" aria-hidden="true">
								<span className="crm-esqueleto crm-esqueleto-texto w-44" />
							</p>
						}
					>
						<TotalDeContatos consulta={consulta} />
					</Suspense>
				</div>
				<Link className="crm-primary" href="/contatos/novo">
					+ Novo contato
				</Link>
			</div>
			{/* The fields keep what was typed; the `key` resets them when the address changes otherwise. */}
			<Form key={`${tipo} ${busca}`} action="/contatos" className="crm-contact-filters">
				<input
					type="search"
					name="busca"
					aria-label="Buscar contato"
					placeholder="Nome, CPF/CNPJ, telefone ou e-mail"
					defaultValue={busca}
					maxLength={150}
				/>
				<select aria-label="Filtrar contatos" name="tipo" defaultValue={tipo}>
					<option value="">Todos os contatos</option>
					{Object.entries(tipos).map(([chave, rotulo]) => (
						<option value={chave} key={chave}>
							{rotulo}
						</option>
					))}
				</select>
				<button className="crm-secondary">Filtrar</button>
				{(busca || tipo) && <Link href="/contatos">Limpar filtros</Link>}
			</Form>
			<Suspense key={`lista ${consulta}`} fallback={<EsqueletoContatos />}>
				<ListaDeContatos filtros={filtros} />
			</Suspense>
		</main>
	);
}
