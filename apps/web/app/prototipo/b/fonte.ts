import { Alegreya, Alegreya_Sans } from "next/font/google";

/** Terra em sem serifa, água em itálico serifado, como numa carta náutica. */
export const terra = Alegreya_Sans({
	subsets: ["latin"],
	weight: ["400", "500", "700", "800"],
	variable: "--terra",
});
export const agua = Alegreya({ subsets: ["latin"], style: "italic", variable: "--agua" });
