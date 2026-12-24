import CabecalhoPainel from "@/app/components/CabecalhoPainel";
import { densidadeAtual } from "@/lib/densidade-servidor";
import { temaAtual } from "@/lib/tema-servidor";

/**
 * Shell of the internal panel: the side menu and the top bar stay mounted across navigations,
 * so only the page below them (its `<main>`) changes or shows the loading state. Each page
 * still checks the role itself: this layout does not render again on client navigation. The
 * `data-tema` and `data-densidade` attributes carry the appearance chosen in this browser
 * (`app/tema.css` and `app/globals.css`).
 *
 * @param props - Layout props.
 * @param props.children - The page.
 *
 * @returns The panel shell with the page.
 */
export default async function LayoutPainel({ children }: { children: React.ReactNode }) {
	// The wrapper keeps the page's `<main>` right after the top bar (`.crm-topbar + main` in
	// globals.css). Without it, React inserts the new `<main>` at the end of `<body>`, after the
	// route announcer, and the content loses its place beside the side menu.
	return (
		<div
			className="crm-painel"
			data-tema={await temaAtual()}
			data-densidade={await densidadeAtual()}
		>
			<CabecalhoPainel />
			{children}
		</div>
	);
}
