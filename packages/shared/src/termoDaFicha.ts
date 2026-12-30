/**
 * Termo da ficha cadastral, por versão. Cada envio guarda a versão aceita: nunca mude nem apague
 * um texto que já esteve no ar; acrescente outra versão.
 */
export const TERMOS_DA_FICHA = {
	"1": [
		"Declaro serem verdadeiros os dados acima, e reservo ao locador ou a seu representante legal o direito de recusar este cadastro, total ou parcial, sem declarar-me os motivos. Sendo as chaves do imóvel entregues depois da assinatura do contrato, declaro conhecer o contrato-Padrão da Administradora do Imóvel, responsabilizando-me pelo aluguel, contas de água, luz, condomínio, Impostos ou taxas devidas, bem como, por eventuais danos causados ao mesmo. Autorizo e concedo à Garcia Negócios Imobiliários Ltda, o direito de proceder a consulta do cadastro junto a órgãos ou empresas especializadas em análise de crédito.",
		"Estou ciente de que a Garcia Negócios Imobiliários Ltda usará os dados e documentos desta ficha para analisar o cadastro, preparar o contrato e administrar a locação, conforme a Lei Geral de Proteção de Dados (Lei 13.709/2018). Eles poderão ser vistos pela equipe da imobiliária e pelas empresas de análise de crédito. O locador será informado do resultado da análise e de informações sobre a renda e, quando a imobiliária não administrar a locação, poderá receber os dados e documentos desta ficha. Se o cadastro não for aprovado, serão apagados em até 30 dias. Se for aprovado, ficarão guardados enquanto forem necessários para a locação e para cumprir obrigações legais. Posso pedir acesso, correção ou exclusão dos meus dados pelos canais de atendimento da imobiliária.",
	],
} as const;

/** Versão do termo que a ficha mostra e que o envio precisa aceitar. */
export const VERSAO_DO_TERMO = "1" satisfies keyof typeof TERMOS_DA_FICHA;
