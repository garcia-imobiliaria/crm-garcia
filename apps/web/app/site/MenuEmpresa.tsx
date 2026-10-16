"use client";

import Link from "next/link";
import { useEffect, useRef } from "react";

/**
 * Company menu of the showcase header; closes on outside click and Escape.
 *
 * @returns The rendered element.
 */
export default function MenuEmpresa() {
	const menu = useRef<HTMLDetailsElement>(null);
	useEffect(() => {
		const fora = (e: Event) => {
			if (menu.current && !menu.current.contains(e.target as Node)) menu.current.open = false;
		};
		const tecla = (e: KeyboardEvent) => {
			if (e.key === "Escape" && menu.current?.open) {
				menu.current.open = false;
				menu.current.querySelector("summary")?.focus();
			}
		};
		document.addEventListener("pointerdown", fora);
		document.addEventListener("focusin", fora);
		document.addEventListener("keydown", tecla);
		return () => {
			document.removeEventListener("pointerdown", fora);
			document.removeEventListener("focusin", fora);
			document.removeEventListener("keydown", tecla);
		};
	}, []);
	return (
		<details
			ref={menu}
			className="g-company-menu"
			onClick={(e) => {
				if ((e.target as Element).closest("a") && menu.current) menu.current.open = false;
			}}
		>
			<summary>A empresa ⌄</summary>
			<div>
				<Link href="/site/quem-somos">Quem somos</Link>
				<Link href="/site/privacidade">Política de privacidade</Link>
				<a href="#contato-garcia">Onde estamos</a>
			</div>
		</details>
	);
}
