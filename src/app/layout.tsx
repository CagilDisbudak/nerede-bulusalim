import type { Metadata, Viewport } from "next";
import { Sofia_Sans, Sofia_Sans_Extra_Condensed } from "next/font/google";
import "./globals.css";

const text = Sofia_Sans({ variable: "--font-text", subsets: ["latin", "latin-ext"] });
const sign = Sofia_Sans_Extra_Condensed({ variable: "--font-sign", subsets: ["latin", "latin-ext"] });

export const metadata: Metadata = {
  title: "Nerede buluşalım?",
  description: "Arkadaşlarının geldiği yerleri ekle, İstanbul'da yolu en adil paylaştıran semti bul.",
};

export const viewport: Viewport = { themeColor: "#9c2a78" };

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="tr" className={`${text.variable} ${sign.variable}`}>
      <body>{children}</body>
    </html>
  );
}
