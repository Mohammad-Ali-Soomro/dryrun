import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "DryRun — AI exam tutor",
    short_name: "DryRun",
    description:
      "An AI exam tutor that explains course material on a shared whiteboard and helps you solve the next step.",
    start_url: "/",
    display: "standalone",
    background_color: "#f8faf6",
    theme_color: "#f8faf6",
    orientation: "any",
    categories: ["education", "productivity"],
    icons: [
      {
        src: "/icons/icon-192.png",
        sizes: "192x192",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/icons/icon-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "maskable",
      },
    ],
  };
}
