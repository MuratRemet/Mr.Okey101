import type { MetadataRoute } from "next";

// Maakt OQTime installeerbaar als app op Android en iPhone (PWA).
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "OQTime",
    short_name: "OQTime",
    description: "Okey. Anytime. Anywhere.",
    id: "/",
    start_url: "/",
    scope: "/",
    display: "standalone",
    orientation: "portrait",
    background_color: "#12153d",
    theme_color: "#12153d",
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/icons/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
