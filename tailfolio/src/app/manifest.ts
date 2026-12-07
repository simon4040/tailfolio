import type { MetadataRoute } from "next";

/** Lets phones install Tailfolio to the home screen with its own icon, full-screen and quick shortcuts. */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Tailfolio",
    short_name: "Tailfolio",
    description: "Every token you hold. Every token worth finding. A Solana portfolio and discovery app built on CoinGecko data.",
    start_url: "/",
    scope: "/",
    display: "standalone",
    orientation: "portrait",
    background_color: "#08080a",
    theme_color: "#08080a",
    categories: ["finance", "business"],
    icons: [
      { src: "/pwa-icon/192", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/pwa-icon/512", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icon.svg", sizes: "any", type: "image/svg+xml" },
    ],
    shortcuts: [
      { name: "Long Tail Radar", url: "/radar", description: "New, trending and high-volume tokens" },
      { name: "Compare tokens", url: "/compare" },
      { name: "Watchlist", url: "/watchlist" },
    ],
  };
}
