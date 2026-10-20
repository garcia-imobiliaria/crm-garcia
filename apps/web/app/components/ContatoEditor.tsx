"use client";
import {
	acknowledgement,
	CONTACT_PHONES_MAX,
	contactAccessUsersResponse,
	contactDocumentCreatedResponse,
	contactWriteResponse,
	type ContactAccessUser,
	type ContactDetail,
	type ContactSaved,
} from "@crm/shared";
import Image from "next/image";
import { useCallback, useEffect, useState } from "react";
import { enviarApi, enviarArquivo } from "@/lib/api-client";
import MetodoRepasse from "./MetodoRepasse";
import bancos from "@/lib/bancos.json";
import {
	ajustarAgencia,
	ajustarConta,
	corpoContato,
	formatarCampo,
	mascaraTelefone,
	PAISES_TELEFONE,
	separarTelefone,
	tipoPix,
	validarContato,
	type TelefoneForm,
} from "@/lib/contato";
import { DocumentosPendentes, FotoContatoCampo, type DocumentoPendente } from "./AnexosNovoContato";
import DocumentosContato from "./DocumentosContato";
import EnderecoCampos, { type CamposEndereco } from "./EnderecoCampos";
import RelacoesContato from "./RelacoesContato";
import SeletorBusca from "./SeletorBusca";
import { mensagemDeErro } from "./tipos";

/** Names of the contact roles, as tags show them. */
export const papeisContato: Record<string, string> = {
	lead: "Lead",
	proprietario: "Proprietário",
	inquilino: "Inquilino",
	fiador: "Fiador",
	comprador: "Comprador",
	corretor: "Corretor",
	captador: "Captador",
	interessado: "Interessado",
};

/** Contact as the editor receives it: empty for a new one, the contact file when editing. */
export type ContatoInicial = Partial<ContactDetail>;

/** Bank account and Pix key as the form edits them. */
type DadosBancarios = Record<
	"banco" | "agencia" | "conta" | "tipo" | "pix_tipo" | "pix" | "repasse_metodo",
	string | undefined
>;

/** Form state. */
interface ContatoEditavel {
	id?: string;
	nome: string;
	email: string;
	tipo_pessoa: "fisica" | "juridica";
	sexo: string;
	cpf: string;
	cnpj: string;
	rg: string;
	orgao_expedidor: string;
	nacionalidade: string;
	estado_civil: string;
	profissao: string;
	endereco: CamposEndereco & { pais?: string | null };
	dados_bancarios: Partial<DadosBancarios>;
	privado: boolean;
	acesso_usuarios: string[];
	bloqueados: string[];
	tem_foto: boolean;
}

type CampoTexto =
	| "nome"
	| "email"
	| "cpf"
	| "cnpj"
	| "rg"
	| "orgao_expedidor"
	| "nacionalidade"
	| "estado_civil"
	| "profissao";
type CampoBanco = "agencia" | "conta" | "pix";

const OPCOES_BANCOS = bancos.map((b) => {
	const nome = `${String(b.code).padStart(3, "0")} - ${b.fullName}`;
	return { value: nome, label: nome };
});

/** How a user with permanent access is described: management by role, the broker as owner. */
const ACESSO_FIXO: Record<ContactAccessUser["perfil"], string> = {
	administrador: "Administrador",
	gerente: "Gerente",
	corretor: "Responsável",
};

/**
 * Initial form state from the contact being edited.
 *
 * @param c - Contact, or empty for a new one.
 *
 * @returns The form state.
 */
function iniciar(c: ContatoInicial): ContatoEditavel {
	return {
		...(c.id ? { id: c.id } : {}),
		nome: c.nome ?? "",
		email: c.email ?? "",
		tipo_pessoa: c.tipo_pessoa ?? "fisica",
		sexo: c.sexo ?? "",
		cpf: c.cpf ?? "",
		cnpj: c.cnpj ?? "",
		rg: c.rg ?? "",
		orgao_expedidor: c.orgao_expedidor ?? "",
		nacionalidade: c.nacionalidade ?? "",
		estado_civil: c.estado_civil ?? "",
		profissao: c.profissao ?? "",
		endereco: { ...c.endereco },
		dados_bancarios: { ...c.dados_bancarios },
		privado: c.privado ?? false,
		acesso_usuarios: c.acesso_usuarios ?? [],
		bloqueados: c.bloqueados ?? [],
		tem_foto: c.tem_foto ?? false,
	};
}

/**
 * Create or edit form of a contact: photo, identity, phones with country, address with
 * suggestions, bank account and Pix, documents, personal links and who can see the contact.
 * The compact layout (inside the property form) keeps only identity and phones.
 *
 * @param props - Component props.
 * @param props.inicial - Initial values; empty for a new contact.
 * @param props.compacto - Compact layout for use inside another form.
 * @param props.semTitulo - Leaves the heading to the page.
 * @param props.onSalvar - Called with the saved contact.
 * @param props.onCancelar - Called when the user cancels.
 *
 * @returns The rendered element.
 */
export default function ContatoEditor({
	inicial = {},
	compacto = false,
	semTitulo = false,
	onSalvar,
	onCancelar,
}: {
	inicial?: ContatoInicial;
	compacto?: boolean;
	semTitulo?: boolean;
	onSalvar: (contato: ContactSaved) => void;
	onCancelar: () => void;
}) {
	const [d, setD] = useState(() => iniciar(inicial)),
		[telefones, setTelefones] = useState<TelefoneForm[]>(() =>
			(inicial.telefones?.length ? inicial.telefones : [{ numero: inicial.telefone ?? "" }]).map(
				(t) => separarTelefone(t.numero, "ddi" in t ? t.ddi : undefined),
			),
		),
		[pendentes, setPendentes] = useState<DocumentoPendente[]>([]),
		[foto, setFoto] = useState<File | null>(null),
		[removerFoto, setRemoverFoto] = useState(false),
		[invalidos, setInvalidos] = useState<Record<string, string>>({}),
		[usuarios, setUsuarios] = useState<ContactAccessUser[]>([]),
		[carregandoAcessos, setCarregandoAcessos] = useState(true),
		[erro, setErro] = useState(""),
		[busy, setBusy] = useState(false);
	const gerenciar = !d.id || inicial.gerenciar_acesso !== false;
	const enderecoSet = useCallback(
		(atualizar: (atual: ContatoEditavel["endereco"]) => ContatoEditavel["endereco"]) =>
			setD((a) => ({ ...a, endereco: atualizar(a.endereco) })),
		[],
	);
	useEffect(() => {
		if (compacto || !gerenciar) return;
		let ativo = true;
		enviarApi("/contatos-acessos", contactAccessUsersResponse, { method: "GET" })
			.then((r) => {
				if (ativo) setUsuarios(r?.dados ?? []);
			})
			.catch((e: unknown) => {
				if (ativo) setErro(mensagemDeErro(e));
			})
			.finally(() => {
				if (ativo) setCarregandoAcessos(false);
			});
		return () => {
			ativo = false;
		};
	}, [compacto, gerenciar]);
	const mudar = <K extends keyof ContatoEditavel>(k: K, v: ContatoEditavel[K]) =>
		setD((a) => ({ ...a, [k]: v }));
	const mudarBanco = (k: keyof DadosBancarios, v: string) =>
		setD((a) => ({ ...a, dados_bancarios: { ...a.dados_bancarios, [k]: v } }));
	const marcador = (k: string) =>
		invalidos[k] && (
			<b className="crm-field-error-icon" title={invalidos[k]} aria-hidden="true">
				!
			</b>
		);
	const campo = (k: CampoTexto, n: string, t = "text", max = 160) => (
		<label className="crm-field" key={k}>
			<span>
				{n}
				{marcador(k)}
			</span>
			<input
				aria-invalid={!!invalidos[k]}
				type={t}
				maxLength={max}
				value={d[k]}
				onChange={(e) => mudar(k, formatarCampo(e.target.value, k))}
			/>
		</label>
	);
	const campoBanco = (k: CampoBanco, n: string, max: number) => (
		<label className="crm-field" key={k}>
			<span>
				{n}
				{marcador(k)}
			</span>
			<input
				aria-invalid={!!invalidos[k]}
				type="text"
				maxLength={max}
				value={d.dados_bancarios[k] ?? ""}
				onChange={(e) => mudarBanco(k, formatarCampo(e.target.value, k === "pix" ? tipoPix(d) : k))}
				onBlur={(e) => {
					if (k === "agencia") mudarBanco(k, ajustarAgencia(e.target.value));
					if (k === "conta") mudarBanco(k, ajustarConta(e.target.value));
				}}
			/>
		</label>
	);
	function mostrarErro(mensagem: string, campos: Record<string, string>) {
		setErro(mensagem);
		setInvalidos(campos);
		window.scrollTo({ top: 0, behavior: "smooth" });
	}
	async function salvar() {
		const erros = validarContato(d, telefones);
		if (Object.keys(erros).length) {
			mostrarErro(Object.values(erros).join(" "), erros);
			return;
		}
		setBusy(true);
		setErro("");
		setInvalidos({});
		try {
			const body = corpoContato(d, telefones, { compacto, gerenciar });
			const r = await enviarApi(d.id ? `/contatos/${d.id}` : "/contatos", contactWriteResponse, {
				method: d.id ? "PUT" : "POST",
				body,
			});
			if (!r) throw Error("A API não devolveu o contato salvo.");
			const id = r.dados.id;
			// Se um envio seguinte falhar, o contato já existe: salvar de novo o edita em vez de duplicar.
			setD((a) => ({ ...a, id }));
			if (removerFoto && !foto) {
				await enviarApi(`/contatos/${id}/foto`, acknowledgement, { method: "DELETE" });
				setRemoverFoto(false);
			}
			if (foto) {
				try {
					await enviarArquivo(`/contatos/${id}/foto`, acknowledgement, foto, "PUT");
				} catch {
					throw Error("Contato salvo, mas a foto não foi enviada. Tente salvar novamente.");
				}
				setFoto(null);
				setD((a) => ({ ...a, tem_foto: true }));
			}
			for (const item of pendentes) {
				try {
					await enviarArquivo(
						`/contatos/${id}/documentos?${new URLSearchParams({ tipo: item.tipo }).toString()}`,
						contactDocumentCreatedResponse,
						item.arquivo,
					);
				} catch (e) {
					throw Error(
						`Contato salvo. ${mensagemDeErro(e, "Falha no documento. Tente novamente.")}`,
					);
				}
				setPendentes((a) => a.filter((x) => x !== item));
			}
			onSalvar(r.dados);
		} catch (e) {
			const mensagem = mensagemDeErro(e);
			const campos: Record<string, string> = {};
			const minusculas = mensagem.toLowerCase();
			for (const k of ["nome", "email", "cpf", "cnpj", "rg", "pix"])
				if (minusculas.includes(k)) campos[k] = mensagem;
			if (minusculas.includes("telefone"))
				telefones.forEach((_, i) => {
					campos[`telefone${String(i)}`] = mensagem;
				});
			mostrarErro(mensagem, campos);
		} finally {
			setBusy(false);
		}
	}
	const opcoesPaises = [
		...PAISES_TELEFONE.map((p) => ({
			value: p.iso,
			label: `${p.nome} +${p.ddi}`,
			icone: (
				<Image
					className="crm-country-flag"
					src={`/flags/${p.iso}.svg`}
					width={24}
					height={16}
					alt=""
					unoptimized
				/>
			),
		})),
		{ value: "outro", label: "Outro código internacional" },
	];
	const atualizarTelefone = (i: number, mudanca: Partial<TelefoneForm>) =>
		setTelefones((a) => a.map((x, j) => (j === i ? { ...x, ...mudanca } : x)));
	return (
		<section
			className="crm-inline-contact crm-contact-editor"
			aria-label={d.id ? "Editar contato" : "Novo contato"}
		>
			{!semTitulo && <h2>{d.id ? "Editar contato" : "Novo contato"}</h2>}
			{erro && (
				<div className="crm-error-banner" role="alert">
					⚠ {erro}
				</div>
			)}
			{!compacto && (
				<FotoContatoCampo
					setFoto={setFoto}
					fotoAtual={d.id && d.tem_foto && !removerFoto ? `/api/contatos/${d.id}/foto` : null}
					onRemoverFoto={() => setRemoverFoto(true)}
				/>
			)}
			<div className="crm-form-grid crm-contact-basics">
				<label className="crm-field crm-small-select">
					Pessoa
					<select
						value={d.tipo_pessoa}
						onChange={(e) =>
							mudar("tipo_pessoa", e.target.value === "juridica" ? "juridica" : "fisica")
						}
					>
						<option value="fisica">Física</option>
						<option value="juridica">Jurídica</option>
					</select>
				</label>
				{campo("nome", d.tipo_pessoa === "juridica" ? "Razão social" : "Nome completo")}
				{campo("email", "E-mail", "email", 150)}
				{!compacto && d.tipo_pessoa === "fisica" && (
					<label className="crm-field crm-small-select">
						Sexo
						<select
							value={d.sexo || "nao_informado"}
							onChange={(e) => mudar("sexo", e.target.value)}
						>
							<option value="nao_informado">Não informado</option>
							<option value="masculino">Masculino</option>
							<option value="feminino">Feminino</option>
							<option value="outro">Outro</option>
						</select>
					</label>
				)}
			</div>
			{!compacto && (
				<div className="crm-form-grid">
					{d.tipo_pessoa === "fisica" ? (
						<>
							{campo("cpf", "CPF", "text", 20)}
							{campo("rg", "RG (opcional)", "text", 30)}
							{d.rg && campo("orgao_expedidor", "Órgão expedidor", "text", 40)}
						</>
					) : (
						campo("cnpj", "CNPJ", "text", 20)
					)}
				</div>
			)}
			{/* Qualificação usada nos contratos. */}
			{!compacto && d.tipo_pessoa === "fisica" && (
				<div className="crm-form-grid">
					{campo("nacionalidade", "Nacionalidade", "text", 200)}
					{campo("estado_civil", "Estado civil", "text", 200)}
					{campo("profissao", "Profissão", "text", 200)}
				</div>
			)}
			<div className="crm-phone-heading">
				<strong>Telefone</strong>
				{/* O editor compacto só conhece o telefone principal. */}
				{!compacto && (
					<button
						type="button"
						className="crm-secondary"
						aria-label="Adicionar telefone"
						disabled={telefones.length >= CONTACT_PHONES_MAX}
						onClick={() =>
							setTelefones((a) => [...a, { pais: "BR", ddi: "55", codigo: "", numero: "" }])
						}
					>
						+
					</button>
				)}
			</div>
			<div className="crm-phone-grid">
				{telefones.map((t, i) => {
					const pais = PAISES_TELEFONE.find((p) => p.iso === t.pais);
					const chave = `telefone${String(i)}`;
					return (
						<div className="crm-phone-row" key={i}>
							<SeletorBusca
								compacto
								label={
									telefones.length > 1 ? `País do telefone ${String(i + 1)}` : "País do telefone"
								}
								valor={t.pais}
								icone={
									t.pais === "outro" ? (
										"＋"
									) : (
										<Image
											className="crm-country-flag"
											src={`/flags/${t.pais}.svg`}
											width={24}
											height={16}
											alt={pais?.nome ?? "Brasil"}
											unoptimized
										/>
									)
								}
								opcoes={opcoesPaises}
								onChange={(v) =>
									atualizarTelefone(i, {
										pais: v,
										ddi: PAISES_TELEFONE.find((p) => p.iso === v)?.ddi ?? "outro",
									})
								}
							/>
							{t.ddi === "outro" && (
								<label className="crm-field">
									DDI
									<input
										inputMode="numeric"
										maxLength={3}
										value={t.codigo}
										onChange={(e) =>
											atualizarTelefone(i, { codigo: e.target.value.replace(/\D/g, "") })
										}
									/>
								</label>
							)}
							<label className="crm-field crm-phone-number">
								<span>
									DDD e número
									{marcador(chave)}
								</span>
								<input
									aria-invalid={!!invalidos[chave]}
									type="tel"
									autoComplete="tel-national"
									placeholder="(83) 99999-9999"
									value={mascaraTelefone(t.numero, t.ddi)}
									onChange={(e) => atualizarTelefone(i, { numero: e.target.value })}
								/>
							</label>
							{telefones.length > 1 && (
								<button
									type="button"
									className="crm-text-button"
									aria-label={`Remover telefone ${String(i + 1)}`}
									onClick={() => setTelefones((a) => a.filter((_, j) => j !== i))}
								>
									×
								</button>
							)}
						</div>
					);
				})}
			</div>
			{!compacto && (
				<>
					<details className="crm-contact-section">
						<summary>Endereço</summary>
						<EnderecoCampos valor={d.endereco} setValor={enderecoSet} />
					</details>
					{gerenciar && (
						<>
							<MetodoRepasse
								value={d.dados_bancarios.repasse_metodo ?? "transferencia"}
								onChange={(v) => mudarBanco("repasse_metodo", v)}
							/>
							<details className="crm-contact-section">
								<summary>Conta bancária</summary>
								<div className="crm-form-grid">
									<SeletorBusca
										label="Banco"
										valor={d.dados_bancarios.banco ?? ""}
										opcoes={OPCOES_BANCOS}
										onChange={(v) => mudarBanco("banco", v)}
									/>
									{campoBanco("agencia", "Agência", 20)}
									{campoBanco("conta", "Conta e dígito", 30)}
									<label className="crm-field">
										Tipo de conta
										<select
											value={d.dados_bancarios.tipo ?? "corrente"}
											onChange={(e) => mudarBanco("tipo", e.target.value)}
										>
											<option value="corrente">Conta corrente</option>
											<option value="poupanca">Poupança</option>
										</select>
									</label>
								</div>
							</details>
							<details className="crm-contact-section">
								<summary>Pix</summary>
								<div className="crm-form-grid">
									<label className="crm-field crm-pix-type">
										Tipo de chave
										<select
											value={tipoPix(d)}
											onChange={(e) => mudarBanco("pix_tipo", e.target.value)}
										>
											{[
												["cpf", "CPF"],
												["cnpj", "CNPJ"],
												["celular", "Celular"],
												["email", "E-mail"],
												["aleatoria", "Chave aleatória"],
											].map(([v, n]) => (
												<option key={v} value={v}>
													{n}
												</option>
											))}
										</select>
									</label>
									{campoBanco("pix", "Chave Pix", 160)}
								</div>
							</details>
						</>
					)}
					{!inicial.id && <DocumentosPendentes arquivos={pendentes} setArquivos={setPendentes} />}
					{inicial.id ? (
						<>
							<RelacoesContato contatoId={inicial.id} relacoes={inicial.relacoes ?? []} editar />
							<DocumentosContato contatoId={inicial.id} editar />
						</>
					) : (
						<p className="crm-muted">Salve o contato para adicionar vínculos pessoais.</p>
					)}
					{gerenciar && (
						<section className="crm-contact-section">
							<label className="crm-private-switch">
								<input
									role="switch"
									type="checkbox"
									checked={d.privado}
									onChange={(e) => mudar("privado", e.target.checked)}
								/>
								Contato privado
							</label>
							<details className="crm-access-choices">
								<summary>Definir quem pode visualizar</summary>
								{carregandoAcessos ? (
									<p role="status">Carregando usuários…</p>
								) : (
									<>
										<div className="crm-access-list">
											{usuarios.map((u) => {
												// Gestão e responsável têm acesso permanente, definido no servidor.
												const fixo =
													u.perfil !== "corretor" ||
													u.id === inicial.criado_por ||
													(!d.id && u.atual);
												const marcado =
													fixo ||
													(d.privado
														? d.acesso_usuarios.includes(u.id)
														: !d.bloqueados.includes(u.id));
												return (
													<label key={u.id}>
														<input
															type="checkbox"
															disabled={fixo}
															checked={marcado}
															onChange={(e) => {
																const k = d.privado ? "acesso_usuarios" : "bloqueados",
																	adicionar = d.privado ? e.target.checked : !e.target.checked;
																mudar(
																	k,
																	adicionar
																		? [...new Set([...d[k], u.id])]
																		: d[k].filter((id) => id !== u.id),
																);
															}}
														/>
														<span>
															{u.nome}
															<small>
																{fixo ? `Acesso permanente · ${ACESSO_FIXO[u.perfil]}` : "Corretor"}
															</small>
														</span>
													</label>
												);
											})}
										</div>
										{!usuarios.length && (
											<p role="status">
												Nenhum usuário disponível. Reabra a edição para tentar novamente.
											</p>
										)}
										<p className="crm-muted">
											Marque quem poderá visualizar. As alterações serão aplicadas ao salvar o
											contato.
										</p>
									</>
								)}
							</details>
						</section>
					)}
				</>
			)}
			<div className="crm-contact-editor-actions">
				<button type="button" className="crm-primary" disabled={busy} onClick={() => void salvar()}>
					{busy ? "Salvando…" : "Salvar contato"}
				</button>
				<button type="button" className="crm-secondary" disabled={busy} onClick={onCancelar}>
					Cancelar
				</button>
			</div>
		</section>
	);
}
