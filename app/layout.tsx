import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import { Toaster } from "@/components/ui/sonner";
import "./globals.css";

export const metadata: Metadata = { title: "Hvem kjenner du?" };
export const viewport: Viewport = { width: "device-width", initialScale: 1 };

interface LayoutProps {
  children: ReactNode;
}

const RootLayout = ({ children }: LayoutProps) => (
  <html lang="nb" className="dark">
    <body>
      {children}
      <Toaster theme="dark" position="top-center" />
    </body>
  </html>
);

export default RootLayout;
