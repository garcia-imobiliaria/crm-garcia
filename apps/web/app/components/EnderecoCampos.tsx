"use client";

import { useEffect, useId, useRef, useState } from "react";

import { addressDetailResponse, addressSuggestionsResponse } from "@crm/shared";

import { enviarApi } from "@/lib/api-client";
import { CEP_INDISPONIVEL, CEP_PREENCHIDO, consultarCep } from "@/lib/cep";

import { mensagemDeErro } from "./tipos";

/** Address fields shared by contacts and properties. */
export interface CamposEndereco {
	logradouro?: string | null;
	numero?: string | null;
	complemento?: string | null;
	bairro?: string | null;
	cidade?: string | null;
	estado?: string | null;
	cep?: string | null;
}

/** Text fields this component edits. */
type CampoTexto = "complemento" | "cidade" | "bairro" | "estado" | "cep";

/** Campos com formato próprio, conferidos pelo navegador antes do envio. */
const FORMATOS: Partial<Record<CampoTexto, { pattern: string; aviso: string }>> = {
	estado: {
		pattern: "A[CLMP]|BA|CE|DF|ES|GO|M[AGST]|P[ABEIR]|R[JNORS]|S[CEP]|TO",
		aviso: "UF inválida: use a sigla do estado, como PB.",
	},
	cep: { pattern: String.raw`\d{5}-?\d{3}`, aviso: "CEP inválido: use 8 dígitos." },
};

/**
 * Splits "street, number" as the user types it in one field.
 *
 * @param texto - Typed text.
 *
 * @returns Street and number; the number is empty when the text does not end with one.
 */
export function separarNumero(texto: string): { logradouro: string; numero: string } {
	const correspondencia = /^(.*),\s*(\d[\w/ -]*)$/.exec(texto);
	return { logradouro: correspondencia?.[1] ?? texto, numero: correspondencia?.[2] ?? "" };
}

/**
 * Address fields with automatic lookup by CEP (ViaCEP) and Google suggestions while typing the
 * street. A suggestion only fills the fields after the user picks it (click or Enter); every
 * field stays editable.
 *
 * @param props - Component props.
 * @param props.valor - Current values; other fields of the object are kept.
 * @param props.setValor - Updates the object holding the address.
 * @param props.obrigatorio - Street and CEP, city, neighbourhood and state are required.
 * @param props.erroCep - Why the CEP was refused, to mark the field.
 *
 * @returns The rendered element.
 */
export default function EnderecoCampos<T extends CamposEndereco>({
	valor,
	setValor,
	obrigatorio = false,
	erroCep,
}: {
	valor: T;
	setValor: (atualizar: (atual: T) => T) => void;
	obrigatorio?: boolean;
	erroCep?: string;
}) {
	const [mensagem, setMensagem] = useState(""),
		[busy, setBusy] = useState(false),
		[rascunho, setRascunho] = useState<string | null>(null),
		[opcoes, setOpcoes] = useState<{ id: string; texto: string }[]>([]),
		[aberto, setAberto] = useState(false),
		[ativo, setAtivo] = useState(0);
	const seq = useRef(0),
		sessao = useRef(""),
		buscaSeq = useRef(0),
		root = useRef<HTMLDivElement>(null),
		listId = useId();
	useEffect(() => {
		const fechar = (evento: PointerEvent) => {
			if (evento.target instanceof Node && !root.current?.contains(evento.target)) setAberto(false);
		};
		document.addEventListener("pointerdown", fechar);
		return () => {
			document.removeEventListener("pointerdown", fechar);
		};
	}, []);
	useEffect(() => {
		if (rascunho === null || rascunho.trim().length < 4) return;
		let valido = true;
		const id = ++buscaSeq.current;
		const timer = setTimeout(() => {
			sessao.current ||= crypto.randomUUID();
			const buscarSugestoes = async () => {
				try {
					const resposta = await enviarApi("/enderecos/sugestoes", addressSuggestionsResponse, {
						body: { texto: rascunho, sessao: sessao.current },
					});
					if (!valido || id !== buscaSeq.current || !resposta) return;
					setOpcoes(resposta.dados);
					setAtivo(0);
					setMensagem(
						resposta.dados.length ?
							""
						:	"Nenhum endereço encontrado. Você pode preencher manualmente.",
					);
				} catch (erro) {
					if (valido && id === buscaSeq.current) setMensagem(mensagemDeErro(erro));
				}
			};
			void buscarSugestoes();
		}, 450);
		return () => {
			valido = false;
			clearTimeout(timer);
		};
	}, [rascunho]);
	async function escolher(opcao: { id: string; texto: string }) {
		const id = ++buscaSeq.current;
		setBusy(true);
		setAberto(false);
		try {
			const resposta = await enviarApi("/enderecos/sugestoes", addressDetailResponse, {
				body: { placeId: opcao.id, sessao: sessao.current },
			});
			if (id !== buscaSeq.current || !resposta) return;
			const campos = resposta.dados.endereco;
			// O Google às vezes omite o número que o usuário já digitou.
			const numero =
				campos.numero || /,\s*(\d+[A-Za-z]?)(?:\s|,|$)/.exec(rascunho ?? "")?.[1] || "";
			setValor((atual) => ({ ...atual, ...campos, numero }));
			setRascunho(null);
			setOpcoes([]);
			sessao.current = "";
			setMensagem("Endereço selecionado. Confira o número e o complemento.");
		} catch (erro) {
			setMensagem(mensagemDeErro(erro));
		} finally {
			setBusy(false);
		}
	}
	const limpo = (valor.cep ?? "").replaceAll(/\D/g, "");
	// O CEP que já veio preenchido não é consultado de novo: preserva o endereço salvo.
	const cepInicial = useRef(limpo);
	useEffect(() => {
		if (limpo.length !== 8 || limpo === cepInicial.current) return;
		const abort = new AbortController();
		const id = ++seq.current;
		const timer = setTimeout(() => {
			setBusy(true);
			setMensagem("");
			const preencherPeloCep = async () => {
				try {
					const encontrado = await consultarCep(limpo, abort.signal);
					if (seq.current !== id) return;
					setValor((atual) =>
						(atual.cep ?? "").replaceAll(/\D/g, "") !== limpo ? atual : { ...atual, ...encontrado },
					);
					setMensagem(CEP_PREENCHIDO);
				} catch (erro) {
					if (!abort.signal.aborted) setMensagem(mensagemDeErro(erro, CEP_INDISPONIVEL));
				} finally {
					if (seq.current === id) setBusy(false);
				}
			};
			void preencherPeloCep();
		}, 450);
		return () => {
			clearTimeout(timer);
			abort.abort();
		};
	}, [limpo, setValor]);
	const [original] = useState(valor);
	const campo = (chave: CampoTexto, rotulo: string, max = 100) => {
		// Um cadastro antigo com o campo fora do formato continua editável.
		const formato = valor[chave] === original[chave] ? undefined : FORMATOS[chave];
		return (
			<label className="crm-field" key={chave}>
				<span>
					{rotulo}
					{chave === "cep" && erroCep && (
						<b className="crm-field-error-icon" title={erroCep} aria-hidden="true">
							!
						</b>
					)}
				</span>
				<input
					aria-invalid={chave === "cep" && erroCep ? true : undefined}
					required={obrigatorio && ["cidade", "bairro", "estado", "cep"].includes(chave)}
					pattern={formato?.pattern}
					onInvalid={(evento) => {
						if (evento.currentTarget.validity.patternMismatch)
							evento.currentTarget.setCustomValidity(formato?.aviso ?? "");
					}}
					maxLength={max}
					value={valor[chave] ?? ""}
					onChange={(evento) => {
						evento.target.setCustomValidity("");
						const texto =
							chave === "estado" ? evento.target.value.toUpperCase() : evento.target.value;
						setValor((atual) => ({ ...atual, [chave]: texto }));
					}}
				/>
			</label>
		);
	};
	const opcaoAtiva = aberto ? opcoes[ativo] : undefined;
	return (
		<>
			<div className="crm-form-grid crm-address-street">
				<div ref={root} className="crm-address-search crm-span-2">
					<label className="crm-field">
						<span>Logradouro e número</span>
						<input
							required={obrigatorio}
							maxLength={300}
							autoComplete="off"
							role="combobox"
							aria-autocomplete="list"
							aria-expanded={aberto && opcoes.length > 0}
							aria-controls={listId}
							aria-activedescendant={opcaoAtiva ? `${listId}-${String(ativo)}` : undefined}
							placeholder="Avenida São Pedro, 507"
							value={rascunho ?? [valor.logradouro, valor.numero].filter(Boolean).join(", ")}
							onFocus={() => setAberto(true)}
							onKeyDown={(evento) => {
								if (evento.key === "Escape") setAberto(false);
								if (evento.key === "ArrowDown") {
									evento.preventDefault();
									setAberto(true);
									setAtivo((atual) => Math.min(atual + 1, opcoes.length - 1));
								}
								if (evento.key === "ArrowUp") {
									evento.preventDefault();
									setAtivo((atual) => Math.max(0, atual - 1));
								}
								if (evento.key === "Enter" && opcaoAtiva) {
									evento.preventDefault();
									void escolher(opcaoAtiva);
								}
							}}
							onChange={(evento) => {
								const texto = evento.target.value;
								buscaSeq.current++;
								setRascunho(texto);
								setOpcoes([]);
								setAberto(true);
								setValor((atual) => ({ ...atual, ...separarNumero(texto) }));
							}}
						/>
					</label>
					{aberto && opcoes.length > 0 && (
						<div className="crm-address-options">
							<ul role="listbox" id={listId} aria-label="Sugestões de endereço">
								{opcoes.map((opcao, posicao) => (
									<li
										role="option"
										aria-selected={ativo === posicao}
										id={`${listId}-${String(posicao)}`}
										key={opcao.id}
										onClick={() => void escolher(opcao)}
									>
										{opcao.texto}
									</li>
								))}
							</ul>
							<span className="crm-google-attribution">Google Maps</span>
						</div>
					)}
				</div>
				{campo("complemento", "Complemento")}
			</div>
			<div className="crm-form-grid crm-address-local">
				{campo("cidade", "Cidade")}
				{campo("bairro", "Bairro")}
				{campo("estado", "UF", 2)}
				{campo("cep", "CEP", 9)}
			</div>
			<p className="crm-muted" role="status">
				{busy ? "Consultando endereço…" : mensagem}
			</p>
		</>
	);
}
