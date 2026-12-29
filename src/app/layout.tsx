import type { Metadata, Viewport } from "next";
import { Plus_Jakarta_Sans } from "next/font/google";
import "./globals.css";
import { PersonaProvider } from "@/components/PersonaProvider";
import PwaRegister from "@/components/PwaRegister";

const plusJakartaSans = Plus_Jakarta_Sans({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700", "800"],
  variable: "--font-plus-jakarta-sans",
  display: "swap",
});

export const metadata: Metadata = {
  title: "RupiTrack — AI Finance Tracker",
  description:
    "Catat keuangan harian pakai suara, scan struk AI, dan pantau cashflow dengan mudah.",
  manifest: "/manifest.json",
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: "RupiTrack",
  },
  icons: {
    icon: "/icon-192.png",
    apple: "/icon-192.png",
  },
};

export const viewport: Viewport = {
  themeColor: "#FF9F43",
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="id" className={plusJakartaSans.variable}>
      <body className="font-sans antialiased bg-slate-100 text-[#1E293B]">
        <PwaRegister />
        <PersonaProvider>
          <div
            style={{ backgroundColor: "var(--rt-bg, #FFF8EE)" }}
            className="mx-auto max-w-md min-h-screen shadow-xl transition-colors duration-300"
          >
            {children}
          </div>
        </PersonaProvider>
      </body>
    </html>
  );
}