"use client";

import Image from "next/image";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";

import {
	acknowledgement,
	CONTACT_PHONES_MAX,
	contactAccessUsersResponse,
	contactDocumentCreatedResponse,
	contactWriteResponse,
} from "@crm/shared";

import { enviarApi, enviarArquivo, ErroApi } from "@/lib/api-client";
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
} from "@/lib/contato";
import { ajustarNacionalidade } from "@/lib/nacionalidade";
import { podeDescartar, useAvisoDeSaida } from "@/lib/saida";

import { DocumentosPendentes, FotoContatoCampo } from "./AnexosNovoContato";
import DocumentosContato from "./DocumentosContato";
import EnderecoCampos from "./EnderecoCampos";
import MetodoRepasse from "./MetodoRepasse";
import NacionalidadeCampo from "./NacionalidadeCampo";
import RelacoesContato from "./RelacoesContato";
import SeletorBusca from "./SeletorBusca";
import { mensagemDeErro } from "./tipos";

import type { ContactAccessUser, ContactDetail, ContactSaved } from "@crm/shared";

import type { TelefoneForm } from "@/lib/contato";

import type { DocumentoPendente } from "./AnexosNovoContato";
import type { CamposEndereco } from "./EnderecoCampos";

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

const OPCOES_BANCOS = bancos.map((banco) => {
	const nome = `${String(banco.code).padStart(3, "0")} - ${banco.fullName}`;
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
 * @param contato - Contact, or empty for a new one.
 *
 * @returns The form state.
 */
function iniciar(contato: ContatoInicial): ContatoEditavel {
	return {
		...(contato.id ? { id: contato.id } : {}),
		nome: contato.nome ?? "",
		email: contato.email ?? "",
		tipo_pessoa: contato.tipo_pessoa ?? "fisica",
		sexo: contato.sexo ?? "",
		cpf: contato.cpf ?? "",
		cnpj: contato.cnpj ?? "",
		rg: contato.rg ?? "",
		orgao_expedidor: contato.orgao_expedidor ?? "",
		nacionalidade: contato.nacionalidade ?? "",
		estado_civil: contato.estado_civil ?? "",
		profissao: contato.profissao ?? "",
		endereco: { ...contato.endereco },
		dados_bancarios: { ...contato.dados_bancarios },
		privado: contato.privado ?? false,
		acesso_usuarios: contato.acesso_usuarios ?? [],
		bloqueados: contato.bloqueados ?? [],
		tem_foto: contato.tem_foto ?? false,
	};
}

/**
 * Initial phone rows from the contact being edited; one empty row for a new one.
 *
 * @param contato - Contact, or empty for a new one.
 *
 * @returns The rows.
 */
function iniciarTelefones(contato: ContatoInicial): TelefoneForm[] {
	return (contato.telefones?.length ? contato.telefones : [{ numero: contato.telefone ?? "" }]).map(
		(telefone) => separarTelefone(telefone.numero, "ddi" in telefone ? telefone.ddi : undefined),
	);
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
	const [formulario, setFormulario] = useState(() => iniciar(inicial)),
		[telefones, setTelefones] = useState<TelefoneForm[]>(() => iniciarTelefones(inicial)),
		// O que estava na tela ao abrir, para saber se há algo por salvar.
		[original] = useState(() => JSON.stringify([formulario, telefones])),
		[pendentes, setPendentes] = useState<DocumentoPendente[]>([]),
		[foto, setFoto] = useState<File | null>(null),
		[removerFoto, setRemoverFoto] = useState(false),
		[invalidos, setInvalidos] = useState<Record<string, string>>({}),
		[usuarios, setUsuarios] = useState<ContactAccessUser[]>([]),
		[carregandoAcessos, setCarregandoAcessos] = useState(true),
		[erro, setErro] = useState(""),
		[existente, setExistente] = useState<ErroApi["contatoExistente"]>(),
		[enderecoAberto, setEnderecoAberto] = useState(false),
		[salvo, setSalvo] = useState(false),
		[busy, setBusy] = useState(false);
	// O id do contato novo nasce no formulário: repetir o envio não cadastra outro.
	const idNovo = useRef<string>(undefined);
	const alterado =
		!!foto ||
		removerFoto ||
		pendentes.length > 0 ||
		JSON.stringify([formulario, telefones]) !== original;
	useAvisoDeSaida(alterado && !salvo);
	const gerenciar = !formulario.id || inicial.gerenciar_acesso !== false;
	const enderecoSet = useCallback(
		(atualizar: (atual: ContatoEditavel["endereco"]) => ContatoEditavel["endereco"]) =>
			setFormulario((atual) => ({ ...atual, endereco: atualizar(atual.endereco) })),
		[setFormulario],
	);
	useEffect(() => {
		if (compacto || !gerenciar) return;
		let ativo = true;
		const carregarAcessos = async () => {
			try {
				const resposta = await enviarApi("/contatos-acessos", contactAccessUsersResponse, {
					method: "GET",
				});
				if (ativo) setUsuarios(resposta?.dados ?? []);
			} catch (erro) {
				if (ativo) setErro(mensagemDeErro(erro));
			} finally {
				if (ativo) setCarregandoAcessos(false);
			}
		};
		void carregarAcessos();
		return () => {
			ativo = false;
		};
	}, [compacto, gerenciar]);
	const mudar = <K extends keyof ContatoEditavel>(campo: K, valor: ContatoEditavel[K]) =>
		setFormulario((atual) => ({ ...atual, [campo]: valor }));
	const mudarBanco = (campo: keyof DadosBancarios, valor: string) =>
		setFormulario((atual) => ({
			...atual,
			dados_bancarios: { ...atual.dados_bancarios, [campo]: valor },
		}));
	const marcador = (campo: string) =>
		invalidos[campo] && (
			<b className="crm-field-error-icon" title={invalidos[campo]} aria-hidden="true">
				!
			</b>
		);
	const campo = (chave: CampoTexto, rotulo: string, tipo = "text", max = 160) => (
		<label className={chave === "email" ? "crm-field crm-contact-email" : "crm-field"} key={chave}>
			<span>
				{rotulo}
				{marcador(chave)}
			</span>
			<input
				aria-invalid={!!invalidos[chave]}
				type={tipo}
				maxLength={max}
				value={formulario[chave]}
				onChange={(evento) => mudar(chave, formatarCampo(evento.target.value, chave))}
			/>
		</label>
	);
	const campoBanco = (chave: CampoBanco, rotulo: string, max: number) => (
		<label className="crm-field" key={chave}>
			<span>
				{rotulo}
				{marcador(chave)}
			</span>
			<input
				aria-invalid={!!invalidos[chave]}
				type="text"
				maxLength={max}
				value={formulario.dados_bancarios[chave] ?? ""}
				onChange={(evento) =>
					mudarBanco(
						chave,
						formatarCampo(evento.target.value, chave === "pix" ? tipoPix(formulario) : chave),
					)
				}
				onBlur={(evento) => {
					if (chave === "agencia") mudarBanco(chave, ajustarAgencia(evento.target.value));
					if (chave === "conta") mudarBanco(chave, ajustarConta(evento.target.value));
				}}
			/>
		</label>
	);
	function mostrarErro(
		mensagem: string,
		campos: Record<string, string>,
		contatoExistente?: ErroApi["contatoExistente"],
	) {
		setExistente(contatoExistente);
		if (campos.cep) setEnderecoAberto(true);
		setErro(mensagem);
		setInvalidos(campos);
		window.scrollTo({ top: 0, behavior: "smooth" });
	}
	async function salvar() {
		const erros = validarContato(formulario, telefones, inicial);
		if (Object.keys(erros).length) {
			mostrarErro(Object.values(erros).join(" "), erros);
			return;
		}
		setBusy(true);
		setErro("");
		setExistente(undefined);
		setInvalidos({});
		try {
			const body = corpoContato(formulario, telefones, { compacto, gerenciar });
			const editar = (id: string) =>
				enviarApi(`/contatos/${id}`, contactWriteResponse, { method: "PUT", body });
			let resposta;
			if (formulario.id) resposta = await editar(formulario.id);
			else {
				idNovo.current ??= crypto.randomUUID();
				resposta = await enviarApi("/contatos", contactWriteResponse, {
					method: "POST",
					body: { ...body, id: idNovo.current },
				});
				// O envio anterior chegou a gravar: o que está na tela pode ter mudado desde então.
				if (resposta?.repetido) resposta = await editar(idNovo.current);
			}
			if (!resposta) throw new Error("A API não devolveu o contato salvo.");
			const id = resposta.dados.id;
			// Se um envio seguinte falhar, o contato já existe: salvar de novo o edita em vez de duplicar.
			setFormulario((atual) => ({ ...atual, id }));
			if (removerFoto && !foto) {
				await enviarApi(`/contatos/${id}/foto`, acknowledgement, { method: "DELETE" });
				setRemoverFoto(false);
			}
			if (foto) {
				try {
					await enviarArquivo(`/contatos/${id}/foto`, acknowledgement, foto, "PUT");
				} catch {
					throw new Error("Contato salvo, mas a foto não foi enviada. Tente salvar novamente.");
				}
				setFoto(null);
				setFormulario((atual) => ({ ...atual, tem_foto: true }));
			}
			for (const item of pendentes) {
				try {
					await enviarArquivo(
						`/contatos/${id}/documentos?${new URLSearchParams({ tipo: item.tipo }).toString()}`,
						contactDocumentCreatedResponse,
						item.arquivo,
					);
				} catch (falha) {
					throw new Error(
						`Contato salvo. ${mensagemDeErro(falha, "Falha no documento. Tente novamente.")}`,
						{ cause: falha },
					);
				}
				setPendentes((atual) => atual.filter((pendente) => pendente !== item));
			}
			// O botão segue desativado até a página trocar.
			setSalvo(true);
			onSalvar(resposta.dados);
		} catch (falha) {
			const mensagem = mensagemDeErro(falha);
			const recusa = falha instanceof ErroApi ? falha : undefined;
			const campos: Record<string, string> = { ...recusa?.campos };
			// Sem os campos na resposta, a mensagem diz quais marcar.
			const minusculas = recusa?.campos ? "" : mensagem.toLowerCase();
			for (const campo of ["nome", "email", "cpf", "cnpj", "rg", "pix"])
				if (minusculas.includes(campo)) campos[campo] = mensagem;
			if (campos.telefone || minusculas.includes("telefone"))
				telefones.forEach((_, posicao) => {
					campos[`telefone${String(posicao)}`] = mensagem;
				});
			mostrarErro(mensagem, campos, recusa?.contatoExistente);
			setBusy(false);
		}
	}
	const opcoesPaises = [
		...PAISES_TELEFONE.map((pais) => ({
			value: pais.iso,
			label: `${pais.nome} +${pais.ddi}`,
			icone: (
				<Image
					className="crm-country-flag"
					src={`/flags/${pais.iso}.svg`}
					width={24}
					height={16}
					alt=""
					unoptimized
				/>
			),
		})),
		{ value: "outro", label: "Outro código internacional" },
	];
	const atualizarTelefone = (posicao: number, mudanca: Partial<TelefoneForm>) =>
		setTelefones((atual) =>
			atual.map((telefone, posicaoTelefone) =>
				posicaoTelefone === posicao ? { ...telefone, ...mudanca } : telefone,
			),
		);
	return (
		<section
			className="crm-inline-contact crm-contact-editor"
			aria-label={formulario.id ? "Editar contato" : "Novo contato"}
		>
			{!semTitulo && <h2>{formulario.id ? "Editar contato" : "Novo contato"}</h2>}
			{erro && (
				<div className="crm-error-banner" role="alert">
					⚠ {erro}
					{existente && (
						<>
							{" "}
							<Link href={`/contatos/${existente.id}`} target="_blank" prefetch={false}>
								Abrir contato em nova aba
							</Link>
						</>
					)}
				</div>
			)}
			{!compacto && (
				<FotoContatoCampo
					setFoto={setFoto}
					fotoAtual={
						formulario.id && formulario.tem_foto && !removerFoto ?
							`/api/contatos/${formulario.id}/foto`
						:	null
					}
					onRemoverFoto={() => setRemoverFoto(true)}
				/>
			)}
			<div className="crm-form-grid crm-contact-basics">
				<label className="crm-field crm-small-select">
					Pessoa
					<select
						value={formulario.tipo_pessoa}
						onChange={(evento) =>
							mudar("tipo_pessoa", evento.target.value === "juridica" ? "juridica" : "fisica")
						}
					>
						<option value="fisica">Física</option>
						<option value="juridica">Jurídica</option>
					</select>
				</label>
				{campo("nome", formulario.tipo_pessoa === "juridica" ? "Razão social" : "Nome completo")}
				{campo("email", "E-mail", "email", 150)}
				{!compacto && formulario.tipo_pessoa === "fisica" && (
					<label className="crm-field crm-small-select">
						Sexo
						<select
							value={formulario.sexo || "nao_informado"}
							onChange={(evento) =>
								setFormulario((atual) => ({
									...atual,
									sexo: evento.target.value,
									nacionalidade: ajustarNacionalidade(atual.nacionalidade, evento.target.value),
								}))
							}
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
					{formulario.tipo_pessoa === "fisica" ?
						<>
							{campo("cpf", "CPF", "text", 20)}
							{campo("rg", "RG (opcional)", "text", 30)}
							{formulario.rg && campo("orgao_expedidor", "Órgão expedidor", "text", 40)}
						</>
					:	campo("cnpj", "CNPJ", "text", 20)}
				</div>
			)}
			{/* Qualificação usada nos contratos. */}
			{!compacto && formulario.tipo_pessoa === "fisica" && (
				<div className="crm-form-grid">
					<NacionalidadeCampo
						valor={formulario.nacionalidade}
						tratamento={formulario.sexo}
						onChange={(valor) => mudar("nacionalidade", valor)}
					/>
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
							setTelefones((atual) => [...atual, { pais: "BR", ddi: "55", codigo: "", numero: "" }])
						}
					>
						+
					</button>
				)}
			</div>
			<div className="crm-phone-grid">
				{telefones.map((telefone, posicao) => {
					const pais = PAISES_TELEFONE.find((opcao) => opcao.iso === telefone.pais);
					const chave = `telefone${String(posicao)}`;
					return (
						<div className="crm-phone-row" key={posicao}>
							<SeletorBusca
								compacto
								label={
									telefones.length > 1 ?
										`País do telefone ${String(posicao + 1)}`
									:	"País do telefone"
								}
								valor={telefone.pais}
								icone={
									telefone.pais === "outro" ?
										"＋"
									:	<Image
											className="crm-country-flag"
											src={`/flags/${telefone.pais}.svg`}
											width={24}
											height={16}
											alt={pais?.nome ?? "Brasil"}
											unoptimized
										/>
								}
								opcoes={opcoesPaises}
								onChange={(iso) =>
									atualizarTelefone(posicao, {
										pais: iso,
										ddi: PAISES_TELEFONE.find((opcao) => opcao.iso === iso)?.ddi ?? "outro",
									})
								}
							/>
							{telefone.ddi === "outro" && (
								<label className="crm-field">
									DDI
									<input
										inputMode="numeric"
										maxLength={3}
										value={telefone.codigo}
										onChange={(evento) =>
											atualizarTelefone(posicao, {
												codigo: evento.target.value.replaceAll(/\D/g, ""),
											})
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
									value={mascaraTelefone(telefone.numero, telefone.ddi)}
									onChange={(evento) => atualizarTelefone(posicao, { numero: evento.target.value })}
								/>
							</label>
							{telefones.length > 1 && (
								<button
									type="button"
									className="crm-text-button"
									aria-label={`Remover telefone ${String(posicao + 1)}`}
									onClick={() =>
										setTelefones((atual) =>
											atual.filter((_, posicaoTelefone) => posicaoTelefone !== posicao),
										)
									}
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
					<details
						className="crm-contact-section"
						open={enderecoAberto}
						onToggle={(evento) => setEnderecoAberto(evento.currentTarget.open)}
					>
						<summary>Endereço</summary>
						<EnderecoCampos
							valor={formulario.endereco}
							setValor={enderecoSet}
							erroCep={invalidos.cep}
						/>
					</details>
					{gerenciar && (
						<>
							<MetodoRepasse
								value={formulario.dados_bancarios.repasse_metodo ?? "transferencia"}
								onChange={(metodo) => mudarBanco("repasse_metodo", metodo)}
							/>
							<details className="crm-contact-section">
								<summary>Conta bancária</summary>
								<div className="crm-form-grid">
									<SeletorBusca
										label="Banco"
										valor={formulario.dados_bancarios.banco ?? ""}
										opcoes={OPCOES_BANCOS}
										onChange={(banco) => mudarBanco("banco", banco)}
									/>
									{campoBanco("agencia", "Agência", 20)}
									{campoBanco("conta", "Conta e dígito", 30)}
									<label className="crm-field">
										Tipo de conta
										<select
											value={formulario.dados_bancarios.tipo ?? "corrente"}
											onChange={(evento) => mudarBanco("tipo", evento.target.value)}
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
											value={tipoPix(formulario)}
											onChange={(evento) => mudarBanco("pix_tipo", evento.target.value)}
										>
											{[
												["cpf", "CPF"],
												["cnpj", "CNPJ"],
												["celular", "Celular"],
												["email", "E-mail"],
												["aleatoria", "Chave aleatória"],
											].map(([valor, rotulo]) => (
												<option key={valor} value={valor}>
													{rotulo}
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
					{inicial.id ?
						<>
							<RelacoesContato contatoId={inicial.id} relacoes={inicial.relacoes ?? []} editar />
							<DocumentosContato contatoId={inicial.id} editar />
						</>
					:	<p className="crm-muted">Salve o contato para adicionar vínculos pessoais.</p>}
					{gerenciar && (
						<section className="crm-contact-section">
							<label className="crm-private-switch">
								<input
									role="switch"
									type="checkbox"
									checked={formulario.privado}
									onChange={(evento) => mudar("privado", evento.target.checked)}
								/>
								Contato privado
							</label>
							<details className="crm-access-choices">
								<summary>Definir quem pode visualizar</summary>
								{carregandoAcessos ?
									<p role="status">Carregando usuários…</p>
								:	<>
										<div className="crm-access-list">
											{usuarios.map((usuario) => {
												// Gestão e responsável têm acesso permanente, definido no servidor.
												const fixo =
													usuario.perfil !== "corretor" ||
													usuario.id === inicial.criado_por ||
													(!formulario.id && usuario.atual);
												const marcado =
													fixo ||
													(formulario.privado ?
														formulario.acesso_usuarios.includes(usuario.id)
													:	!formulario.bloqueados.includes(usuario.id));
												return (
													<label key={usuario.id}>
														<input
															type="checkbox"
															disabled={fixo}
															checked={marcado}
															onChange={(evento) => {
																const campo = formulario.privado ? "acesso_usuarios" : "bloqueados",
																	adicionar =
																		formulario.privado ?
																			evento.target.checked
																		:	!evento.target.checked;
																mudar(
																	campo,
																	adicionar ?
																		[...new Set([...formulario[campo], usuario.id])]
																	:	formulario[campo].filter((id) => id !== usuario.id),
																);
															}}
														/>
														<span>
															{usuario.nome}
															<small>
																{fixo ?
																	`Acesso permanente · ${ACESSO_FIXO[usuario.perfil]}`
																:	"Corretor"}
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
								}
							</details>
						</section>
					)}
				</>
			)}
			<div className="crm-contact-editor-actions">
				<button type="button" className="crm-primary" disabled={busy} onClick={() => void salvar()}>
					{busy ? "Salvando…" : "Salvar contato"}
				</button>
				<button
					type="button"
					className="crm-secondary"
					disabled={busy}
					onClick={() => {
						if (podeDescartar(alterado)) onCancelar();
					}}
				>
					Cancelar
				</button>
			</div>
		</section>
	);
}
