import type { NextConfig } from "next";

// As imagens chegam já reduzidas pelo navegador, em até 2 MB.
const config: NextConfig = { experimental: { serverActions: { bodySizeLimit: "3mb" } } };

export default config;
