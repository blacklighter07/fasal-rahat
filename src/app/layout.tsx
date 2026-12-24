import type { Metadata, Viewport } from "next";
import { Mukta } from "next/font/google";
import "./globals.css";

const mukta = Mukta({ subsets: ["devanagari", "latin"], weight: ["400", "600", "700"], display: "swap" });

export const metadata: Metadata = {
  title: { default: "फसल राहत", template: "%s | फसल राहत" },
  description: "फसल क्षति राहत के आवेदन: जाँच, सर्वे, सूची, निर्णय और भुगतान",
  robots: { index: false },
};
export const viewport: Viewport = { width: "device-width", initialScale: 1, themeColor: "#38297c" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="hi" className={mukta.className}>
      <body>{children}</body>
    </html>
  );
}
