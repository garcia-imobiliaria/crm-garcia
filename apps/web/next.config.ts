import path from "node:path";

import type { NextConfig } from "next";

const nextConfig: NextConfig = {
	// Dependencies are hoisted to the workspace root.
	turbopack: { root: path.resolve(import.meta.dirname, "../..") },
	poweredByHeader: false,
	// deploy/web.Dockerfile ships .next/standalone: the server and only the files it traces.
	output: "standalone",
};

export default nextConfig;
