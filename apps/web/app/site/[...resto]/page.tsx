import { notFound } from "next/navigation";

/**
 * Catches every address of the site without a page, so the site's own not-found page answers, with
 * its header and footer, instead of the panel's.
 */
export default function EnderecoDesconhecido() {
	notFound();
}
