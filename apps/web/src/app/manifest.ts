import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Kubo Maker",
    short_name: "Kubo",
    description: "Plataforma operativa de Kubo Maker",
    start_url: "/panel",
    display: "standalone",
    background_color: "#f5f6f7",
    theme_color: "#315f8c",
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
    ],
  };
}
