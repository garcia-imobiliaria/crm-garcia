type Registro = Record<string, unknown>;

/**
 * Converts unknown source objects without assuming their field structure.
 *
 * @param valor - Value from the export.
 *
 * @returns The object, or an empty one.
 */
export function objeto(valor: unknown): Registro {
	return typeof valor === "object" && valor !== null && !Array.isArray(valor) ?
			(valor as Registro)
		:	{};
}

/**
 * Flattens the nested field groups of the official Imobzi contact API.
 *
 * @param valor - `fields` of an Imobzi contact.
 *
 * @returns Field values by name.
 */
export function camposImobzi(valor: unknown): Registro {
	const campos: Registro = {};
	function visitar(valorVisitado: unknown) {
		if (Array.isArray(valorVisitado)) {
			valorVisitado.forEach(visitar);
			return;
		}
		const registro = objeto(valorVisitado);
		if (typeof registro.field_id === "string") campos[registro.field_id] = registro.value;
		else Object.values(registro).forEach(visitar);
	}
	visitar(valor);
	return campos;
}
const texto = (valor: unknown) =>
	typeof valor === "string" ? valor.trim()
	: typeof valor === "number" ? String(valor)
	: "";
const itens = (valor: unknown): unknown[] => (Array.isArray(valor) ? valor : []);

/**
 * Maps only supported contact fields. The original export retains additional fields and conflicts.
 *
 * @param fonteContato - Contact from the export.
 *
 * @returns The contact columns to import.
 */
export function mapearContato(fonteContato: unknown) {
	const registro = objeto(fonteContato),
		fonte = { ...registro, ...camposImobzi(registro.fields) };
	const valor = (chave: string) => texto(fonte[chave]);
	const banco = objeto(itens(registro.bank_data)[0]);
	const pix = objeto(
		itens(registro.pix).find((item) => objeto(item).default) ?? itens(registro.pix)[0],
	);
	const tel = itens(registro.phones)
		.concat([registro.cellphone, registro.phone, fonte.phone])
		.map((item) => texto(objeto(item).number) || texto(item))
		.filter(Boolean);
	const telefones = [...new Set(tel)].slice(0, 10).map((numero) => ({ numero, ddi: "55" }));
	const endereco: Record<string, string> = {};
	for (const [local, remoto] of Object.entries({
		pais: "country",
		cep: "zipcode",
		logradouro: "address",
		complemento: "address_complement",
		bairro: "neighborhood",
		cidade: "city",
		estado: "state",
	})) {
		const remotoTexto = valor(remoto);
		if (remotoTexto) endereco[local] = remotoTexto;
	}
	const dados_bancarios: Record<string, string> = {};
	for (const [chave, valor] of Object.entries({
		banco: texto(banco.bank_code) || texto(banco.bank_name),
		agencia: texto(banco.agency),
		conta: texto(banco.account),
		tipo:
			banco.account_type === "checking_account" ? "corrente"
			: banco.account_type === "savings_account" ? "poupanca"
			: "",
		pix: texto(pix.pix_key),
		pix_tipo: texto(pix.pix_key_type),
	})) {
		if (valor) dados_bancarios[chave] = valor;
	}
	const gender = valor("gender").toLowerCase();
	return {
		imobzi_id: texto(registro.db_id),
		nome: valor("fullname") || valor("name") || `Contato ${texto(registro.code)}`,
		tipo_pessoa: registro.contact_type === "organization" || valor("cnpj") ? "juridica" : "fisica",
		cpf: valor("cpf").replaceAll(/\D/g, "") || null,
		cnpj: valor("cnpj").replaceAll(/[^a-zA-Z0-9]/g, "") || null,
		rg: valor("rg") || null,
		telefone: telefones[0]?.numero ?? null,
		telefones,
		email: valor("email") || texto(itens(registro.emails)[0]) || null,
		sexo:
			gender === "masculino" ? "masculino"
			: gender === "feminino" ? "feminino"
			: "nao_informado",
		nacionalidade: valor("nationality") || null,
		estado_civil: valor("marital_status") || null,
		profissao: valor("profession") || null,
		orgao_expedidor:
			[valor("rg_issue_organ"), valor("rg_issue_state")].filter(Boolean).join("/") || null,
		endereco,
		dados_bancarios,
		privado: registro.private !== false,
	};
}
