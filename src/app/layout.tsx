import type { Metadata, Viewport } from "next";
import { Inter, Geist_Mono } from "next/font/google";
import { Toaster } from "@/components/ui/sonner";
import "./globals.css";

const inter = Inter({ variable: "--font-inter", subsets: ["latin"] });
const geistMono = Geist_Mono({ variable: "--font-geist-mono", subsets: ["latin"] });

export const metadata: Metadata = {
  metadataBase: new URL(process.env.APP_URL ?? "http://localhost:3000"),
  title: { default: "MantraSphere Mart — Electronics & Home Appliances in Nepal", template: "%s | MantraSphere Mart" },
  description:
    "Shop electronics, electrical equipment, home & kitchen appliances, cookware and household essentials online in Nepal. Cash on delivery, eSewa, Khalti and nationwide delivery.",
  applicationName: "MantraSphere Mart",
  openGraph: { type: "website", siteName: "MantraSphere Mart", locale: "en_NP" },
  manifest: "/manifest.webmanifest",
  icons: { icon: "/logo.png", apple: "/logo.png" },
};

export const viewport: Viewport = { themeColor: "#0b1f4b", width: "device-width", initialScale: 1 };

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${inter.variable} ${geistMono.variable} h-full antialiased`}>
      <body className="flex min-h-full flex-col bg-white">
        {children}
        <Toaster richColors position="top-right" />
      </body>
    </html>
  );
}
