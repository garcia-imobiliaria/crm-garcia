import path from "node:path";

import type { NextConfig } from "next";

const nextConfig: NextConfig = {
	// Dependencies are hoisted to the workspace root.
	turbopack: { root: path.resolve(import.meta.dirname, "../..") },
	poweredByHeader: false,
};

export default nextConfig;
