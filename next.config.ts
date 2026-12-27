import type { NextConfig } from "next";

const config: NextConfig = {
  // Só no desenvolvimento: permite abrir o site pelo IP da rede (testar no celular). Se o IP mudar, atualize aqui.
  allowedDevOrigins: ["192.168.101.8"],
  // As imagens chegam já reduzidas pelo navegador, em até 2 MB.
  experimental: { serverActions: { bodySizeLimit: "3mb" } },
};

export default config;
