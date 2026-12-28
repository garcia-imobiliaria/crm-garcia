import { Karla, Sansita } from "next/font/google";

/** Título com o corte arredondado dos letreiros dos anos 70; texto simples. */
export const letreiro = Sansita({
	subsets: ["latin"],
	weight: ["700", "800"],
	variable: "--letreiro",
});
export const corpo = Karla({ subsets: ["latin"], variable: "--corpo" });
