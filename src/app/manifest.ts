import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "LankaHelp – Trusted Local Services",
    short_name: "LankaHelp",
    description: "Emergency roadside mechanics, home repair, coconut cutting, transport and verified local help.",
    start_url: "/",
    display: "standalone",
    background_color: "#0F172A",
    theme_color: "#1E3A8A",
    icons: [
      {
        src: "/favicon.ico",
        sizes: "48x48",
        type: "image/x-icon",
      },
    ],
  };
}
