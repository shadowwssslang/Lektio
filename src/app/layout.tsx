import type { Metadata } from "next";
import {
  Bodoni_Moda,
  Inter,
  Lora,
  Noto_Sans_SC,
  Noto_Serif,
  Noto_Serif_SC,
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
const notoSerifSC = Noto_Serif_SC({
  weight: ["400", "500", "600", "700"],
  variable: "--font-noto-serif-sc",
  display: "swap",
  preload: false,
});
const notoSansSC = Noto_Sans_SC({
  weight: ["400", "500", "600", "700"],
  variable: "--font-noto-sans-sc",
  display: "swap",
  preload: false,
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
  notoSerifSC.variable,
  notoSansSC.variable,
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
    icon: [
      { url: "/favicon.ico", sizes: "any" },
      { url: "/icon.svg", type: "image/svg+xml" },
      { url: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
    ],
    shortcut: "/favicon.ico",
    apple: "/icons/apple-touch-icon.png",
  },
  appleWebApp: {
    capable: true,
    title: "Lektio",
    statusBarStyle: "black-translucent",
  },
};

const THEME_INIT_SCRIPT = `(function(){try{var d=document.documentElement;var raw=localStorage.getItem('lingflow_reader_appearance_v3');var paper='book';if(raw){var p=JSON.parse(raw).paperTheme;if(p==='book'||p==='stone'||p==='sage'||p==='dark'){paper=p;}else if(p==='cream'||p==='auto'){paper='book';}else if(p==='white'){paper='stone';}else if(p==='mint'){paper='sage';}else if(p==='navy'){paper='dark';}}d.setAttribute('data-paper',paper);var savedTheme=localStorage.getItem('lektio_theme');var prefersDark=window.matchMedia&&window.matchMedia('(prefers-color-scheme: dark)').matches;var isDark=savedTheme==='dark'||(savedTheme!=='light'&&(paper==='dark'||prefersDark));if(isDark){d.classList.add('dark');}else{d.classList.remove('dark');}}catch(e){}})();`;

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="zh-CN"
      translate="no"
      suppressHydrationWarning
      className={`notranslate ${fontVars}`}
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
      </head>
      <body
        className="min-h-screen bg-[#FAFAF9] text-[#0C0A09] dark:bg-[#1C1B19] dark:text-[#E2DDD3] antialiased selection:bg-[#0C0A09]/10 selection:text-[#0C0A09] dark:selection:bg-[#E2DDD3]/20 dark:selection:text-[#E2DDD3] notranslate"
        style={{
          fontFamily:
            'var(--font-inter), var(--font-noto-sans-sc), "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif',
        }}
      >
        <DomTranslateGuard />
        {children}
      </body>
    </html>
  );
}
