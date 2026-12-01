import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "DryRun — Urdu AI Tutor & Exam Whiteboard",
    short_name: "DryRun",
    description:
      "AI tutor that speaks Pakistani Urdu with English CS terms while dry-running algorithms step by step on a shared paper whiteboard.",
    start_url: "/",
    display: "standalone",
    background_color: "#0F1115",
    theme_color: "#0F1115",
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
