// Quem vê um registro do Arquivo.
import { gestao } from "./acessoImoveis";

import type { Usuario } from "../comum/tipos";

/**
 * Registro do Arquivo como a pessoa pode vê-lo: a gestão vê todos; o corretor, os seus.
 *
 * @param usuario - Quem consulta.
 * @param evento - Autor do registro.
 * @param evento.criado_por - Id do autor.
 *
 * @returns `true` quando o registro é visível.
 */
export const podeVerEvento = (usuario: Usuario, evento: { criado_por: string | null }) =>
	gestao(usuario) || evento.criado_por === usuario.id;
