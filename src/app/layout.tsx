import type { Metadata } from "next";
import {
  Bodoni_Moda,
  Inter,
  Lora,
  Noto_Serif,
  Open_Sans,
  Poppins,
  Roboto,
  Rubik,
  Spectral,
} from "next/font/google";
import "./globals.css";
import { DomTranslateGuard } from "@/components/DomTranslateGuard";

const lora = Lora({ subsets: ["latin"], variable: "--font-lora", display: "swap" });
const rubik = Rubik({ subsets: ["latin"], variable: "--font-rubik", display: "swap" });
const spectral = Spectral({
  subsets: ["latin"],
  weight: ["400", "600", "700"],
  variable: "--font-spectral",
  display: "swap",
});
const poppins = Poppins({
  subsets: ["latin"],
  weight: ["400", "600", "700"],
  variable: "--font-poppins",
  display: "swap",
});
const inter = Inter({ subsets: ["latin"], variable: "--font-inter", display: "swap" });
const openSans = Open_Sans({ subsets: ["latin"], variable: "--font-open-sans", display: "swap" });
const roboto = Roboto({
  subsets: ["latin"],
  weight: ["400", "500", "700"],
  variable: "--font-roboto",
  display: "swap",
});
const notoSerif = Noto_Serif({
  subsets: ["latin"],
  weight: ["400", "600", "700"],
  variable: "--font-noto-serif",
  display: "swap",
});
const bodoni = Bodoni_Moda({
  subsets: ["latin"],
  weight: ["400", "600", "700"],
  variable: "--font-bodoni",
  display: "swap",
});

const fontVars = [
  lora.variable,
  rubik.variable,
  spectral.variable,
  poppins.variable,
  inter.variable,
  openSans.variable,
  roboto.variable,
  notoSerif.variable,
  bodoni.variable,
].join(" ");

export const metadata: Metadata = {
  title: "Lektio — Immersive Reading & Native Shadowing",
  description:
    "Multi-user, multi-language immersive reading, 5-level vocabulary tracking, and standard native-accent sentence shadowing.",
  other: {
    google: "notranslate",
  },
  manifest: "/manifest.webmanifest",
  icons: {
    apple: "/icons/apple-touch-icon.png",
  },
  appleWebApp: {
    capable: true,
    title: "Lektio",
    statusBarStyle: "black-translucent",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="zh-CN" translate="no" className={`notranslate ${fontVars}`}>
      <body className="min-h-screen bg-white text-slate-900 antialiased selection:bg-blue-100 selection:text-blue-950 notranslate">
        <DomTranslateGuard />
        {children}
      </body>
    </html>
  );
}
