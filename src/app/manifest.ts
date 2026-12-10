import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "MantraSphere Mart",
    short_name: "MantraSphere",
    description: "Electronics, appliances & home essentials across Nepal",
    start_url: "/",
    display: "standalone",
    background_color: "#ffffff",
    theme_color: "#0b1f4b",
    // Add 192px and 512px PNG icons from the final brand assets for full install support.
    icons: [{ src: "/logo.png", sizes: "533x591", type: "image/png", purpose: "any" }],
  };
}
