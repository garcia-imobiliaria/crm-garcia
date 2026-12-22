import Link from "next/link";

import { contactListResponse } from "@crm/shared";

import ContatosPainel from "@/app/components/ContatosPainel";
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

/**
 * Contact list with search, role filter and pages; the chosen contact opens beside the list.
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
	const consulta = new URLSearchParams({ busca, tipo, page: String(page) });
	const resposta = await buscarApiObrigatoria(
		`/contatos?${consulta.toString()}`,
		contactListResponse,
	);
	const pagina = (numero: number) =>
		`/contatos?${new URLSearchParams({ busca, tipo, page: String(numero) }).toString()}`;
	return (
		<main>
			<div className="crm-page-heading">
				<div>
					<p className="crm-eyebrow">RELACIONAMENTOS</p>
					<h1>Contatos</h1>
					<p>{resposta.total} contato(s) no seu acesso.</p>
				</div>
				<Link className="crm-primary" href="/contatos/novo">
					+ Novo contato
				</Link>
			</div>
			<form className="crm-contact-filters">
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
			</form>
			<ContatosPainel key={consulta.toString()} contatos={resposta.dados} />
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
		</main>
	);
}
