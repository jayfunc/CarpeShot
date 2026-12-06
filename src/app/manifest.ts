import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "CarpeShot — Screenshot beautifier",
    short_name: "CarpeShot",
    description:
      "Free, open-source screenshot beautifier with device mockups, annotations, redaction, 6K export and video.",
    start_url: "/",
    display: "standalone",
    background_color: "#f4f1ea",
    theme_color: "#2C7364",
    icons: [
      { src: "/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png" },
      {
        src: "/icon-512-maskable.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "maskable",
      },
    ],
  };
}
