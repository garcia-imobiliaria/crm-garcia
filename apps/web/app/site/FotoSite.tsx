"use client";

import Image from "next/image";

import { enderecoDaFoto } from "@/lib/foto-site";

import type { ImageProps } from "next/image";

/**
 * Photo of the public site, downloaded in the size the screen needs.
 *
 * @param props - The props of `next/image`; `sizes` says how wide the photo is shown.
 * @param props.alt - Alternative text.
 *
 * @returns The rendered element.
 */
export default function FotoSite({
	alt,
	...props
}: Omit<ImageProps, "loader" | "src"> & { src: string }) {
	return <Image {...props} alt={alt} loader={enderecoDaFoto} />;
}
