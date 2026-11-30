import type { MetadataRoute } from "next";
import { POKER_TITLE } from "../lib/site-metadata";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: POKER_TITLE,
    short_name: POKER_TITLE,
    description: "Estimate stories and run retrospectives with your team.",
    start_url: "/",
    scope: "/",
    display: "standalone",
    background_color: "#ffffff",
    theme_color: "#172554",
    icons: [
      {
        src: "/icons/story-poker-192.png",
        sizes: "192x192",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/icons/story-poker-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/icons/story-poker-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "maskable",
      },
    ],
  };
}
