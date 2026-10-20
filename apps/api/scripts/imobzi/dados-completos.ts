type Registro = Record<string, unknown>;

/** Converts unknown source objects without assuming their field structure. */
export function objeto(v: unknown): Registro {
	return typeof v === "object" && v !== null && !Array.isArray(v) ? (v as Registro) : {};
}

/** Flattens the nested field groups of the official Imobzi contact API. */
export function camposImobzi(v: unknown): Registro {
	const r: Registro = {};
	function visitar(x: unknown) {
		if (Array.isArray(x)) {
			x.forEach(visitar);
			return;
		}
		const o = objeto(x);
		if (typeof o.field_id === "string") r[o.field_id] = o.value;
		else Object.values(o).forEach(visitar);
	}
	visitar(v);
	return r;
}
const texto = (v: unknown) =>
	typeof v === "string" ? v.trim() : typeof v === "number" ? String(v) : "";
const itens = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);

/** Maps only supported contact fields. The original export retains additional fields and conflicts. */
export function mapearContato(v: unknown) {
	const o = objeto(v),
		f = { ...o, ...camposImobzi(o.fields) };
	const valor = (k: string) => texto(f[k]);
	const banco = objeto(itens(o.bank_data)[0]);
	const pix = objeto(itens(o.pix).find((x) => objeto(x).default) ?? itens(o.pix)[0]);
	const tel = itens(o.phones)
		.concat([o.cellphone, o.phone, f.phone])
		.map((x) => texto(objeto(x).number) || texto(x))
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
		const t = valor(remoto);
		if (t) endereco[local] = t;
	}
	const dados_bancarios: Record<string, string> = {};
	for (const [k, v] of Object.entries({
		banco: texto(banco.bank_code) || texto(banco.bank_name),
		agencia: texto(banco.agency),
		conta: texto(banco.account),
		tipo:
			banco.account_type === "checking_account"
				? "corrente"
				: banco.account_type === "savings_account"
					? "poupanca"
					: "",
		pix: texto(pix.pix_key),
		pix_tipo: texto(pix.pix_key_type),
	})) {
		if (v) dados_bancarios[k] = v;
	}
	const gender = valor("gender").toLowerCase();
	return {
		imobzi_id: texto(o.db_id),
		nome: valor("fullname") || valor("name") || `Contato ${texto(o.code)}`,
		tipo_pessoa: o.contact_type === "organization" || valor("cnpj") ? "juridica" : "fisica",
		cpf: valor("cpf").replace(/\D/g, "") || null,
		cnpj: valor("cnpj").replace(/[^a-zA-Z0-9]/g, "") || null,
		rg: valor("rg") || null,
		telefone: telefones[0]?.numero ?? null,
		telefones,
		email: valor("email") || texto(itens(o.emails)[0]) || null,
		sexo:
			gender === "masculino" ? "masculino" : gender === "feminino" ? "feminino" : "nao_informado",
		nacionalidade: valor("nationality") || null,
		estado_civil: valor("marital_status") || null,
		profissao: valor("profession") || null,
		orgao_expedidor:
			[valor("rg_issue_organ"), valor("rg_issue_state")].filter(Boolean).join("/") || null,
		endereco,
		dados_bancarios,
		privado: o.private !== false,
	};
}
