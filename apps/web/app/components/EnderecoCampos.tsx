"use client";
import { addressDetailResponse, addressSuggestionsResponse } from "@crm/shared";
import { useEffect, useId, useRef, useState } from "react";
import * as z from "zod";
import { enviarApi } from "@/lib/api-client";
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

/** ViaCEP answer: the address of a CEP, or `erro` when the CEP does not exist. */
const enderecoViaCep = z.object({
	erro: z.union([z.boolean(), z.string()]).optional(),
	logradouro: z.string().optional(),
	bairro: z.string().optional(),
	localidade: z.string().optional(),
	uf: z.string().optional(),
});

/**
 * Splits "street, number" as the user types it in one field.
 *
 * @param texto - Typed text.
 *
 * @returns Street and number; the number is empty when the text does not end with one.
 */
export function separarNumero(texto: string): { logradouro: string; numero: string } {
	const m = /^(.*),\s*(\d[\w/ -]*)$/.exec(texto);
	return { logradouro: m?.[1] ?? texto, numero: m?.[2] ?? "" };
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
 *
 * @returns The rendered element.
 */
export default function EnderecoCampos<T extends CamposEndereco>({
	valor,
	setValor,
	obrigatorio = false,
}: {
	valor: T;
	setValor: (atualizar: (atual: T) => T) => void;
	obrigatorio?: boolean;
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
		const fechar = (e: PointerEvent) => {
			if (e.target instanceof Node && !root.current?.contains(e.target)) setAberto(false);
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
			enviarApi("/enderecos/sugestoes", addressSuggestionsResponse, {
				body: { texto: rascunho, sessao: sessao.current },
			})
				.then((r) => {
					if (!valido || id !== buscaSeq.current || !r) return;
					setOpcoes(r.dados);
					setAtivo(0);
					setMensagem(
						r.dados.length ? "" : "Nenhum endereço encontrado. Você pode preencher manualmente.",
					);
				})
				.catch((e: unknown) => {
					if (valido && id === buscaSeq.current) setMensagem(mensagemDeErro(e));
				});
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
			const r = await enviarApi("/enderecos/sugestoes", addressDetailResponse, {
				body: { placeId: opcao.id, sessao: sessao.current },
			});
			if (id !== buscaSeq.current || !r) return;
			const campos = r.dados.endereco;
			// O Google às vezes omite o número que o usuário já digitou.
			const numero =
				campos.numero || /,\s*(\d+[A-Za-z]?)(?:\s|,|$)/.exec(rascunho ?? "")?.[1] || "";
			setValor((a) => ({ ...a, ...campos, numero }));
			setRascunho(null);
			setOpcoes([]);
			sessao.current = "";
			setMensagem("Endereço selecionado. Confira o número e o complemento.");
		} catch (e) {
			setMensagem(mensagemDeErro(e));
		} finally {
			setBusy(false);
		}
	}
	const limpo = (valor.cep ?? "").replace(/\D/g, "");
	// O CEP que já veio preenchido não é consultado de novo: preserva o endereço salvo.
	const cepInicial = useRef(limpo);
	useEffect(() => {
		if (limpo.length !== 8 || limpo === cepInicial.current) return;
		const abort = new AbortController();
		const id = ++seq.current;
		const timer = setTimeout(() => {
			setBusy(true);
			setMensagem("");
			fetch(`https://viacep.com.br/ws/${limpo}/json/`, { signal: abort.signal })
				.then(async (r) => {
					const v = enderecoViaCep.parse(await r.json());
					if (!r.ok || v.erro) throw Error("CEP não encontrado. Preencha manualmente.");
					if (seq.current !== id) return;
					setValor((a) =>
						(a.cep ?? "").replace(/\D/g, "") !== limpo
							? a
							: {
									...a,
									logradouro: v.logradouro || a.logradouro,
									bairro: v.bairro || a.bairro,
									cidade: v.localidade || a.cidade,
									estado: v.uf || a.estado,
								},
					);
					setMensagem("Endereço preenchido pelo CEP. Confira os dados.");
				})
				.catch((e: unknown) => {
					if (!abort.signal.aborted)
						setMensagem(mensagemDeErro(e, "Consulta indisponível. Preencha manualmente."));
				})
				.finally(() => {
					if (seq.current === id) setBusy(false);
				});
		}, 450);
		return () => {
			clearTimeout(timer);
			abort.abort();
		};
	}, [limpo, setValor]);
	const campo = (k: CampoTexto, n: string, max = 100) => (
		<label className="crm-field" key={k}>
			<span>{n}</span>
			<input
				required={obrigatorio && ["cidade", "bairro", "estado", "cep"].includes(k)}
				maxLength={max}
				value={valor[k] ?? ""}
				onChange={(e) => {
					const texto = k === "estado" ? e.target.value.toUpperCase() : e.target.value;
					setValor((a) => ({ ...a, [k]: texto }));
				}}
			/>
		</label>
	);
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
							onKeyDown={(e) => {
								if (e.key === "Escape") setAberto(false);
								if (e.key === "ArrowDown") {
									e.preventDefault();
									setAberto(true);
									setAtivo((i) => Math.min(i + 1, opcoes.length - 1));
								}
								if (e.key === "ArrowUp") {
									e.preventDefault();
									setAtivo((i) => Math.max(0, i - 1));
								}
								if (e.key === "Enter" && opcaoAtiva) {
									e.preventDefault();
									void escolher(opcaoAtiva);
								}
							}}
							onChange={(e) => {
								const texto = e.target.value;
								buscaSeq.current++;
								setRascunho(texto);
								setOpcoes([]);
								setAberto(true);
								setValor((a) => ({ ...a, ...separarNumero(texto) }));
							}}
						/>
					</label>
					{aberto && opcoes.length > 0 && (
						<div className="crm-address-options">
							<ul role="listbox" id={listId} aria-label="Sugestões de endereço">
								{opcoes.map((o, i) => (
									<li
										role="option"
										aria-selected={ativo === i}
										id={`${listId}-${String(i)}`}
										key={o.id}
										onClick={() => void escolher(o)}
									>
										{o.texto}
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
