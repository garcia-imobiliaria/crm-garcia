"use client";

import { useRouter } from "next/navigation";
import { useId, useState } from "react";

import { messageResponse } from "@crm/shared";

import { chamarApi } from "@/lib/api-client";

import type { UserRecord } from "@crm/shared";

/**
 * How a person gets into the panel, on the account page: a pending invitation can be sent again or
 * cancelled; an account in use can receive a link to create another password.
 *
 * @param props - Component props.
 * @param props.conta - Account shown.
 *
 * @returns The rendered section.
 */
export default function AcessoDaConta({ conta }: { conta: UserRecord }) {
	const titulo = useId();
	const router = useRouter();
	const [ocupado, setOcupado] = useState(false);
	const [erro, setErro] = useState("");
	const [mensagem, setMensagem] = useState("");
	async function executar(caminho: string, method: "POST" | "DELETE") {
		setOcupado(true);
		setErro("");
		setMensagem("");
		const resposta = await chamarApi(`/usuarios/${conta.id}/${caminho}`, messageResponse, {
			method,
		});
		setOcupado(false);
		if (!resposta.ok) {
			setErro(resposta.mensagem);
			return;
		}
		if (method === "DELETE") {
			router.push("/usuarios");
			router.refresh();
		} else setMensagem(resposta.dados.mensagem);
	}
	async function cancelar() {
		if (window.confirm(`Cancelar o convite de ${conta.nome}? O link enviado deixa de valer.`))
			await executar("convite", "DELETE");
	}
	return (
		<section className="crm-sheet crm-usuario-form" aria-labelledby={titulo}>
			<h2 id={titulo}>Acesso</h2>
			<p className="crm-usuario-ajuda">
				{conta.convite_pendente ?
					"Convite pendente: a pessoa ainda não criou a senha. Reenviar cria um link novo, de 7 dias, e o anterior deixa de valer."
				:	"Envia por e-mail um link de 30 minutos para a pessoa criar outra senha. A senha atual vale até lá."
				}
			</p>
			<div className="crm-actions">
				{conta.convite_pendente ?
					<>
						<button
							type="button"
							className="crm-secondary"
							disabled={ocupado || !conta.ativo}
							onClick={() => void executar("convite", "POST")}
						>
							Reenviar convite
						</button>
						<button
							type="button"
							className="crm-secondary"
							disabled={ocupado}
							onClick={() => void cancelar()}
						>
							Cancelar convite
						</button>
					</>
				:	<button
						type="button"
						className="crm-secondary"
						disabled={ocupado || !conta.ativo}
						onClick={() => void executar("nova-senha", "POST")}
					>
						Enviar link de nova senha
					</button>
				}
			</div>
			{erro && <p role="alert">{erro}</p>}
			{mensagem && <p role="status">{mensagem}</p>}
		</section>
	);
}
