import type { Metadata } from "next";
import { Figtree, Marcellus } from "next/font/google";
import "./globals.css";

const figtree = Figtree({ variable: "--font-figtree", subsets: ["latin"] });
const marcellus = Marcellus({ variable: "--font-marcellus", subsets: ["latin"], weight: "400" });

export const metadata: Metadata = {
  title: { default: "Sabhya", template: "%s | Sabhya" },
  description: "A council of AI agents that plans, writes and designs marketing for a small business, while the owner watches and decides.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${figtree.variable} ${marcellus.variable}`}>
      <body>{children}</body>
    </html>
  );
}
