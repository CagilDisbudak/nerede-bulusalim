import type { Metadata, Viewport } from "next";
import { Sofia_Sans, Sofia_Sans_Extra_Condensed } from "next/font/google";
import "./globals.css";

const text = Sofia_Sans({ variable: "--font-text", subsets: ["latin", "latin-ext"] });
const sign = Sofia_Sans_Extra_Condensed({ variable: "--font-sign", subsets: ["latin", "latin-ext"] });

// Paylaşım görselinin tam adresi için; Vercel bu değişkeni kendisi verir.
const host = process.env.VERCEL_PROJECT_PRODUCTION_URL;

export const metadata: Metadata = {
  metadataBase: new URL(host ? `https://${host}` : "http://localhost:3000"),
  title: "Nerede buluşalım?",
  description: "Arkadaşlarının geldiği yerleri ekle, İstanbul, Ankara ya da İzmir'de yolu en adil paylaştıran semti bul.",
};

export const viewport: Viewport = {
  colorScheme: "light dark",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#9c2a78" },
    { media: "(prefers-color-scheme: dark)", color: "#6f1d56" },
  ],
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="tr" className={`${text.variable} ${sign.variable}`}>
      <body>{children}</body>
    </html>
  );
}
