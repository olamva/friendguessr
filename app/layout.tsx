import type { Metadata, Viewport } from "next";
import { Bricolage_Grotesque, JetBrains_Mono, Plus_Jakarta_Sans } from "next/font/google";
import type { ReactNode } from "react";
import { Toaster } from "@/components/ui/sonner";
import "./globals.css";

const display = Bricolage_Grotesque({
  subsets: ["latin", "latin-ext"],
  weight: ["600", "700", "800"],
  variable: "--font-display",
});

const sans = Plus_Jakarta_Sans({
  subsets: ["latin", "latin-ext"],
  weight: ["400", "500", "600", "700", "800"],
  variable: "--font-sans",
});

const mono = JetBrains_Mono({
  subsets: ["latin"],
  weight: ["500", "700", "800"],
  variable: "--font-mono",
});

export const metadata: Metadata = { title: "Hvem kjenner du?" };
export const viewport: Viewport = { width: "device-width", initialScale: 1 };

interface LayoutProps {
  children: ReactNode;
}

const RootLayout = ({ children }: LayoutProps) => (
  <html lang="nb" className={`dark ${display.variable} ${sans.variable} ${mono.variable}`}>
    <body>
      {children}
      <Toaster theme="dark" position="top-center" />
    </body>
  </html>
);

export default RootLayout;
