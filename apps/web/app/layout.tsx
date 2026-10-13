import "./globals.css";

export const metadata = {
	title: "CRM Imobiliário",
	description: "Gestão de imóveis e equipe da imobiliária",
	robots: { index: false, follow: false },
};

/**
 * Root layout of the application.
 *
 * @param props - Component props.
 * @param props.children - Page content.
 *
 * @returns The document.
 */
export default function RootLayout({ children }: { children: React.ReactNode }) {
	return (
		<html lang="pt-BR" className="h-full antialiased">
			<body className="min-h-full flex flex-col">{children}</body>
		</html>
	);
}
