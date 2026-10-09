import path from "node:path";
import { fileURLToPath } from "node:url";
/** @type {import('next').NextConfig} */
const nextConfig = {
	// Dependencies are hoisted to the workspace root.
	turbopack: { root: path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..") },
	poweredByHeader: false,
};

export default nextConfig;
