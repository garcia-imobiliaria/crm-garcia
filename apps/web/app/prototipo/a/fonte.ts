import { Archivo } from "next/font/google";

/** Uma família só: estreita e pesada nas placas, normal no texto. */
export const fonte = Archivo({ subsets: ["latin"], axes: ["wdth"], variable: "--fonte" });
