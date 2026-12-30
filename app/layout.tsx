import type { Metadata, Viewport } from "next";
import { Plus_Jakarta_Sans } from "next/font/google";
import "./globals.css";
import GlobalCommandMenu from "@/components/GlobalCommandMenu";

const huruf = Plus_Jakarta_Sans({ subsets: ["latin"], variable: "--font-kos" });

export const metadata: Metadata = {
  title: "Kos-App Management System",
  description: "Sistem pengelolaan kamar dan operasional kos harian.",
  manifest: "/manifest.json",
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: "Kos-App",
  },
};

// Memisahkan themeColor ke generateViewport sesuai standar Next.js terbaru
export const viewport: Viewport = {
  themeColor: "#ffffff",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="id" className={huruf.variable}>
      <head>
        <link rel="manifest" href="/manifest.json" />
        <meta name="apple-mobile-web-app-capable" content="yes" />
        <meta name="apple-mobile-web-app-status-bar-style" content="default" />
        <meta name="apple-mobile-web-app-title" content="Kos-App" />
      </head>
      <body style={{ margin: 0, padding: 0, minHeight: '100vh' }}>
        {children}
        
        {/* Global Command Menu (Ctrl + K) aktif secara otomatis di seluruh aplikasi */}
        <GlobalCommandMenu />
      </body>
    </html>
  );
}