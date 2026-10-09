const STATUS = ["disponivel", "reservado", "alugado", "vendido", "inativo"];
const FINALIDADES = [
	"venda",
	"aluguel",
	"venda_aluguel",
	"temporada",
	"venda_temporada",
	"aluguel_temporada",
	"venda_aluguel_temporada",
];
const TEXTOS = {
	titulo: 100,
	descricao: 50000,
	tipo_imovel: 50,
	cep: 9,
	logradouro: 200,
	numero: 20,
	complemento: 100,
	bairro: 100,
	cidade: 100,
	estado: 2,
	nome_condominio: 150,
	numero_apartamento: 20,
};
const INTEIROS = ["quartos", "suites", "banheiros", "vagas_garagem", "ano_construcao", "andar"];
const CONTAGENS = ["quartos", "suites", "banheiros", "vagas_garagem"];
const VALORES = [
	"valor_venda",
	"valor_aluguel",
	"valor_temporada",
	"valor_condominio",
	"valor_iptu",
];
const AREAS = ["area_util", "area_total"];
const BOOLEANOS = [
	"mobiliado",
	"aceita_pet",
	"publicado_site",
	"visivel_corretores",
	"destaque",
	"em_condominio",
	"tem_placa",
	"mostrar_valor_site",
	"exclusividade_captacao",
	"exclusividade_venda",
	"publicar_portais",
];
const CAMPOS = [
	...Object.keys(TEXTOS),
	"finalidade",
	"status",
	...INTEIROS,
	...VALORES,
	...AREAS,
	...BOOLEANOS,
	"latitude",
	"longitude",
	"dados_complementares",
];

function validarDadosImovel(body, parcial = false) {
	const erros = [];
	const dados = {};
	if (!body || typeof body !== "object" || Array.isArray(body))
		return { dados, erros: ["Informe um objeto JSON."] };
	const permitidos = [...CAMPOS, "caracteristicas", ...(!parcial ? ["fotos"] : [])];
	for (const campo of Object.keys(body))
		if (!permitidos.includes(campo)) erros.push(`Campo não permitido: ${campo}.`);
	for (const campo of CAMPOS) {
		if (!(campo in body)) continue;
		let valor = body[campo];
		if (campo === "dados_complementares") {
			erros.push(...require("../services/complementosImovel").validarComplementos(valor));
		} else if (campo in TEXTOS) {
			if (valor === null || valor === "") valor = null;
			else if (typeof valor !== "string" || valor.trim().length > TEXTOS[campo]) {
				erros.push(`${campo}: texto inválido (máximo ${TEXTOS[campo]} caracteres).`);
				continue;
			} else valor = valor.trim() || null;
			if (campo === "estado" && valor) {
				valor = valor.toUpperCase();
				if (
					![
						"AC",
						"AL",
						"AP",
						"AM",
						"BA",
						"CE",
						"DF",
						"ES",
						"GO",
						"MA",
						"MT",
						"MS",
						"MG",
						"PA",
						"PB",
						"PR",
						"PE",
						"PI",
						"RJ",
						"RN",
						"RS",
						"RO",
						"RR",
						"SC",
						"SP",
						"SE",
						"TO",
					].includes(valor)
				)
					erros.push("Estado inválido.");
			}
			if (campo === "cep" && valor && !/^\d{5}-?\d{3}$/.test(valor)) erros.push("CEP inválido.");
		} else if (BOOLEANOS.includes(campo)) {
			if (typeof valor !== "boolean" && !(campo === "em_condominio" && valor === null))
				erros.push(`${campo} deve ser verdadeiro ou falso.`);
		} else if (campo === "finalidade" || campo === "status") {
			if (!(campo === "status" ? STATUS : FINALIDADES).includes(valor))
				erros.push(`${campo} inválido.`);
		} else {
			if (valor === "" || valor === null) valor = CONTAGENS.includes(campo) ? 0 : null;
			else {
				if (
					(typeof valor !== "number" && typeof valor !== "string") ||
					(typeof valor === "string" && !/^-?\d+(\.\d+)?$/.test(valor.trim()))
				) {
					erros.push(`${campo} deve ser numérico.`);
					continue;
				}
				valor = Number(valor);
				if (
					Number.isFinite(valor) &&
					[...VALORES, ...AREAS].includes(campo) &&
					Number(valor.toFixed(2)) !== valor
				)
					erros.push(`${campo} deve ter no máximo duas casas decimais.`);
				const max = INTEIROS.includes(campo)
					? 32767
					: VALORES.includes(campo)
						? 999999999999.99
						: AREAS.includes(campo)
							? 99999999.99
							: campo === "latitude"
								? 90
								: 180;
				const min = campo === "latitude" ? -90 : campo === "longitude" ? -180 : 0;
				if (
					!Number.isFinite(valor) ||
					valor < min ||
					valor > max ||
					(INTEIROS.includes(campo) && !Number.isInteger(valor))
				)
					erros.push(`${campo} está fora do intervalo permitido.`);
			}
		}
		dados[campo] = valor;
	}
	for (const campo of ["tipo_imovel", "finalidade"]) {
		if (
			(!parcial || campo in body) &&
			(!dados[campo] || (campo === "titulo" && dados[campo].length < 3))
		)
			erros.push(
				`${campo} é obrigatório${campo === "titulo" ? " e deve ter ao menos 3 caracteres" : ""}.`,
			);
	}
	if (!parcial && "fotos" in body) {
		if (
			!Array.isArray(body.fotos) ||
			body.fotos.length > 100 ||
			body.fotos.some((url) => {
				try {
					const parsed = new URL(url);
					return (
						typeof url !== "string" ||
						url.length > 2048 ||
						!["http:", "https:"].includes(parsed.protocol) ||
						!!parsed.username ||
						!!parsed.password
					);
				} catch {
					return true;
				}
			})
		)
			erros.push("Fotos devem ser uma lista de até 100 URLs HTTP/HTTPS válidas.");
		else dados.fotos = body.fotos;
	}
	if ("caracteristicas" in body) {
		if (
			!Array.isArray(body.caracteristicas) ||
			body.caracteristicas.length > 100 ||
			body.caracteristicas.some(
				(c) => typeof c !== "string" || !/^[a-z][a-z0-9_]{0,79}$/.test(c),
			) ||
			new Set(body.caracteristicas).size !== body.caracteristicas.length
		)
			erros.push("Características devem ser uma lista de até 100 códigos únicos válidos.");
		else dados.caracteristicas = body.caracteristicas;
	}
	if (parcial && !Object.keys(dados).length) erros.push("Nenhum campo válido para atualizar.");
	if (!parcial) erros.push(...validarCoordenadas(dados));
	return { dados, erros };
}

function validarValoresFinalidade(dados) {
	const erros = [];
	const finalidades = typeof dados.finalidade === "string" ? dados.finalidade.split("_") : [];
	if (finalidades.includes("venda") && !(Number(dados.valor_venda) > 0))
		erros.push("Informe um valor de venda maior que zero.");
	if (finalidades.includes("aluguel") && !(Number(dados.valor_aluguel) > 0))
		erros.push("Informe um valor de aluguel maior que zero.");
	if (finalidades.includes("temporada") && !(Number(dados.valor_temporada) > 0))
		erros.push("Informe uma diária de referência de temporada maior que zero.");
	return erros;
}
function validarCoordenadas(dados) {
	const temLatitude = dados.latitude !== null && dados.latitude !== undefined;
	const temLongitude = dados.longitude !== null && dados.longitude !== undefined;
	return temLatitude !== temLongitude
		? ["Informe latitude e longitude juntas, ou remova ambas."]
		: [];
}
module.exports = {
	CAMPOS,
	STATUS,
	FINALIDADES,
	validarDadosImovel,
	validarValoresFinalidade,
	validarCoordenadas,
};
