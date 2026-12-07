import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import type { ReactNode } from "react";
import { Toaster } from "@/components/ui/sonner";
import "./globals.css";

const sans = Geist({ subsets: ["latin", "latin-ext"], variable: "--font-geist" });
const mono = Geist_Mono({ subsets: ["latin"], variable: "--font-geist-mono" });

export const metadata: Metadata = { title: "Hvem kjenner du?" };
export const viewport: Viewport = { width: "device-width", initialScale: 1 };

interface LayoutProps {
  children: ReactNode;
}

const RootLayout = ({ children }: LayoutProps) => (
  <html lang="nb" className={`dark ${sans.variable} ${mono.variable}`}>
    <body>
      {children}
      <Toaster theme="dark" position="top-center" />
    </body>
  </html>
);

export default RootLayout;
