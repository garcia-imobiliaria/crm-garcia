// bcrypt com custo 10: formato já gravado nas contas existentes, verificado por Bun.password.verify.
export const OPCOES_SENHA = { algorithm: "bcrypt", cost: 10 } as const;
