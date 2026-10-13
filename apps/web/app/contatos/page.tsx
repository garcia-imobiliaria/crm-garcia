import Link from "next/link";
import CabecalhoPainel from "@/app/components/CabecalhoPainel";
import { buscarApiObrigatoria, exigirPerfil } from "@/lib/api-server";
import type { ParametrosBusca } from "@/lib/tipos";
import { contactListResponse } from "@crm/shared";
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
 * Contact list with search, role tabs and pages.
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
	const s = await searchParams;
	const busca = typeof s.busca === "string" ? s.busca.slice(0, 150) : "",
		tipo = typeof s.tipo === "string" && tipos[s.tipo] ? s.tipo : "",
		page = typeof s.page === "string" && /^\d+$/.test(s.page) ? Number(s.page) : 1;
	const q = new URLSearchParams({ busca, tipo, page: String(page) });
	const r = await buscarApiObrigatoria(`/contatos?${q.toString()}`, contactListResponse);
	const pagina = (n: number) =>
		`/contatos?${new URLSearchParams({ busca, tipo, page: String(n) }).toString()}`;
	return (
		<>
			<CabecalhoPainel />
			<main>
				<div className="crm-page-heading">
					<div>
						<p className="crm-eyebrow">RELACIONAMENTOS</p>
						<h1>Contatos</h1>
						<p>{r.total} contato(s) no seu acesso.</p>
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
						placeholder="Nome, telefone ou e-mail"
						defaultValue={busca}
						maxLength={150}
					/>
					<select aria-label="Filtrar contatos" name="tipo" defaultValue={tipo}>
						<option value="">Todos os contatos</option>
						{Object.entries(tipos).map(([k, n]) => (
							<option value={k} key={k}>
								{n}
							</option>
						))}
					</select>
					<button className="crm-secondary">Filtrar</button>
					{(busca || tipo) && <Link href="/contatos">Limpar filtros</Link>}
				</form>
				<div className="crm-contacts-grid">
					{r.dados.map((c) => (
						<Link href={`/contatos/${c.id}`} key={c.id} className="crm-sheet crm-contact-card">
							<div className="crm-contact-card-title">
								<span className="crm-contact-avatar">{c.nome.slice(0, 2).toUpperCase()}</span>
								<div>
									<h2>{c.nome}</h2>
									<small>
										{c.tipo_pessoa === "juridica" ? "Pessoa jurídica" : "Pessoa física"}
									</small>
								</div>
							</div>
							<p>{c.telefone || "Telefone não informado"}</p>
							<p>{c.email || "E-mail não informado"}</p>
							<div className="crm-contact-tags">
								{c.papeis.map((t) => (
									<span key={t}>
										{(
											{
												lead: "Lead",
												proprietario: "Proprietário",
												inquilino: "Inquilino",
												fiador: "Fiador",
												corretor: "Corretor",
												captador: "Captador",
												comprador: "Comprador",
												interessado: "Interessado",
												outro: "Outro",
											} as Record<string, string>
										)[t] || t}
									</span>
								))}
							</div>
							{!!c.conflitos.length && (
								<p className="crm-conflict-label">
									Revisar dados repetidos: {c.conflitos.join(", ")}
								</p>
							)}
							<small>Ver detalhes e imóveis ↗</small>
						</Link>
					))}
				</div>
				{!r.total && (
					<div className="crm-empty">
						<h2>Nenhum contato encontrado</h2>
						<p>Altere os filtros ou cadastre um novo contato.</p>
					</div>
				)}
				{r.total_paginas > 1 && (
					<nav className="crm-contact-pagination" aria-label="Páginas de contatos">
						{page > 1 && (
							<Link className="crm-secondary" href={pagina(page - 1)}>
								Anterior
							</Link>
						)}
						<span>
							Página {page} de {r.total_paginas}
						</span>
						{page < r.total_paginas && (
							<Link className="crm-secondary" href={pagina(page + 1)}>
								Próxima
							</Link>
						)}
					</nav>
				)}
			</main>
		</>
	);
}
