"use client";

import { createContext, useContext, useState } from "react";

import type { ReactNode } from "react";

const Contexto = createContext<(aviso: string) => void>(() => undefined);

/**
 * Shows, above a list of requests, what was just decided. The message lives here because the
 * decided request leaves the list with its buttons.
 *
 * @param props - Component props.
 * @param props.children - The list of requests.
 *
 * @returns The rendered element.
 */
export function AvisoDecisao({ children }: { children: ReactNode }) {
	const [aviso, setAviso] = useState("");
	return (
		<Contexto value={setAviso}>
			<div role="status">{aviso && <p className="crm-notice">{aviso}</p>}</div>
			{children}
		</Contexto>
	);
}

/**
 * Function that shows a message above the list of requests.
 *
 * @returns The function.
 */
export const useAvisoDecisao = () => useContext(Contexto);
