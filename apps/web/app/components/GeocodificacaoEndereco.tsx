"use client";

import { useEffect, useRef, useState } from "react";

import { geocodingResponse } from "@crm/shared";

import { enviarApi } from "@/lib/api-client";
import { enderecoGeocodificacao } from "@/lib/geocodificacao";

import type { Coordenada } from "@/lib/tipos";

import type { PontoEndereco } from "./tipos";

/**
 * Fills the coordinates from the address through the API's geocoding, unless the user set the point by hand.
 *
 * @param props - Component props.
 * @param props.imovel - Address and coordinate fields.
 * @param props.onChange - Receives the point found.
 * @param props.onBusy - Reports whether a lookup is running.
 *
 * @returns The rendered element.
 */
export default function GeocodificacaoEndereco({
	imovel,
	onChange,
	onBusy,
}: {
	imovel: PontoEndereco;
	onChange: (ponto: Coordenada) => void;
	onBusy: (ocupado: boolean) => void;
}) {
	const endereco = enderecoGeocodificacao(imovel);
	const coordenadas = `${imovel.latitude ?? ""}|${imovel.longitude ?? ""}`;
	const temPonto =
		imovel.latitude !== "" &&
		imovel.latitude != null &&
		imovel.longitude !== "" &&
		imovel.longitude != null;
	const chave = process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY || "";
	const anterior = useRef({ endereco: temPonto ? endereco : "", coordenadas }),
		callbacks = useRef({ onChange, onBusy });
	const [mensagem, setMensagem] = useState(""),
		[tentativa, setTentativa] = useState(0);
	useEffect(() => {
		callbacks.current = { onChange, onBusy };
	}, [onChange, onBusy]);
	useEffect(() => {
		// Uma mudança de coordenadas durante a consulta é um ajuste manual: prevalece sobre a resposta pendente.
		if (anterior.current.coordenadas !== coordenadas) {
			anterior.current = { endereco, coordenadas };
			return;
		}
		if (!chave || !endereco || anterior.current.endereco === endereco) return;
		let cancelado = false,
			limite: ReturnType<typeof setTimeout> | undefined;
		callbacks.current.onBusy(true);
		const localizar = async () => {
			anterior.current.endereco = endereco;
			setMensagem("Localizando endereço no Google…");
			try {
				const consulta = async () => {
					if (cancelado) return null;
					const resposta = await enviarApi("/geocodificacao", geocodingResponse, {
						body: { endereco },
					});
					return resposta?.dados ?? null;
				};
				const resultado = await Promise.race([
					consulta(),
					new Promise<never>((_, reject) => {
						limite = setTimeout(
							() =>
								reject(
									new Error(
										"A consulta demorou demais. Tente novamente ou marque o ponto manualmente.",
									),
								),
							12000,
						);
					}),
				]);
				if (cancelado || !resultado) return;
				callbacks.current.onChange(resultado.ponto);
				setMensagem(
					resultado.aproximado ?
						"Ponto aproximado preenchido. Confira e ajuste o pino antes de salvar."
					:	"Coordenadas preenchidas pelo endereço. Confira o pino e salve o imóvel.",
				);
			} catch (erro) {
				const falha = erro as Error & { code?: string };
				if (!cancelado)
					setMensagem(
						falha.code === "REQUEST_DENIED" ?
							"Consulta recusada pelo Google. Habilite a Geocoding API e confira as restrições da chave."
						: falha.code === "ZERO_RESULTS" ?
							"Endereço não encontrado. Confira os campos ou marque o ponto manualmente."
						: falha.code === "OVER_QUERY_LIMIT" ?
							"Limite de consultas do Google atingido. Tente mais tarde ou marque o ponto manualmente."
						:	falha.message ||
							"Não foi possível localizar. Confira a Geocoding API ou marque o ponto manualmente.",
					);
			} finally {
				clearTimeout(limite);
				if (!cancelado) callbacks.current.onBusy(false);
			}
		};
		const timer = setTimeout(() => void localizar(), 1200);
		return () => {
			cancelado = true;
			clearTimeout(timer);
			clearTimeout(limite);
			callbacks.current.onBusy(false);
		};
	}, [endereco, coordenadas, chave, tentativa]);
	return (
		<div className="crm-geocode-status">
			<p className="crm-muted" role="status">
				{!chave ?
					"Configure a chave do Google Maps para localizar automaticamente."
				:	mensagem ||
					"Ao preencher logradouro, cidade e UF, o ponto será buscado automaticamente. Ajustes manuais são preservados."
				}
			</p>
			{chave && endereco && (
				<button
					type="button"
					className="crm-text-button"
					onClick={() => {
						anterior.current.endereco = "";
						setTentativa((atual) => atual + 1);
					}}
				>
					Buscar ponto pelo endereço novamente
				</button>
			)}
		</div>
	);
}
