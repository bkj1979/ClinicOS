import type { Metadata } from "next";
import { appName } from "@/lib/app-config";
import "./globals.css";

export const metadata: Metadata = {
  title: `${appName} — Intelligent Medical Practice Management`,
  description: "State-of-the-art, AI-native clinic operating system for modern healthcare practices. ABDM & NABH compliant.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" data-scroll-behavior="smooth">
      <body className="antialiased font-sans">
        {children}
      </body>
    </html>
  );
}
