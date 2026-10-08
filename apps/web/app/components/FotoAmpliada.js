"use client";
import { useState } from "react";
import Image from "next/image";
import { fotoAmpliada } from "@/lib/foto-url";
export default function FotoAmpliada({ src, alt, ...props }) {
	const [falha, setFalha] = useState(null);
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
