import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import { headers } from "next/headers";
import type { ReactNode } from "react";
import { Toaster } from "@/components/ui/sonner";
import { dicts, langOf } from "@/lib/i18n";
import { LangProvider } from "@/lib/lang";
import "./globals.css";

const sans = Geist({ subsets: ["latin", "latin-ext"], variable: "--font-geist" });
const mono = Geist_Mono({ subsets: ["latin"], variable: "--font-geist-mono" });

const requestLang = async () => langOf((await headers()).get("accept-language"));

export const generateMetadata = async (): Promise<Metadata> => ({ title: dicts[await requestLang()].name });
export const viewport: Viewport = { width: "device-width", initialScale: 1 };

interface LayoutProps {
  children: ReactNode;
}

const RootLayout = async ({ children }: LayoutProps) => {
  const lang = await requestLang();
  return (
    <html lang={lang} className={`dark ${sans.variable} ${mono.variable}`}>
      <body>
        <LangProvider lang={lang}>{children}</LangProvider>
        <Toaster theme="dark" position="top-center" />
      </body>
    </html>
  );
};

export default RootLayout;
