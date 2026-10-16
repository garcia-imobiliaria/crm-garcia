"use client";

import Image from "next/image";
import { useState } from "react";

import { fotoAmpliada } from "@/lib/foto-url";

import type { ImageProps } from "next/image";

/**
 * Image that asks for the large version of a photo and falls back to the original URL when that fails.
 *
 * @param props - Component props.
 * @param props.src - Photo URL.
 * @param props.alt - Alternative text.
 *
 * @returns The rendered element.
 */
export default function FotoAmpliada({
	src,
	alt,
	...props
}: Omit<ImageProps, "src" | "alt"> & { src: string; alt: string }) {
	const [falha, setFalha] = useState<string | null>(null);
	const grande = fotoAmpliada(src);
	return (
		<Image
			{...props}
			alt={alt}
			src={falha === grande ? src : grande}
			unoptimized
			onError={() => setFalha(grande)}
		/>
	);
}
