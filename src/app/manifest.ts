import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Keuangan Yayasan Ibad el Rahman",
    short_name: "Ibad el Rahman",
    description:
      "Sistem pencatatan dan transparansi infaq bulanan Yayasan Ibad el Rahman.",
    start_url: "/",
    display: "standalone",
    background_color: "#F5F6F3",
    theme_color: "#132A1E",
    lang: "id",
    icons: [
      {
        src: "/icon-192x192.png",
        sizes: "192x192",
        type: "image/png",
      },
      {
        src: "/icon-512x512.png",
        sizes: "512x512",
        type: "image/png",
      },
    ],
  };
}
