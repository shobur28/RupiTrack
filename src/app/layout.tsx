import type { Metadata, Viewport } from "next";
import { Plus_Jakarta_Sans } from "next/font/google";
import "./globals.css";
import { PersonaProvider } from "@/components/PersonaProvider";
import PwaRegister from "@/components/PwaRegister";
import DesktopSidebar from "@/components/DesktopSidebar";
import SplashScreen from "@/components/SplashScreen";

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
          <SplashScreen />
          <div
            style={{ backgroundColor: "var(--rt-bg, #FFF8EE)" }}
            className="min-h-screen transition-colors duration-300"
          >
            <div className="mx-auto w-full max-w-md lg:max-w-6xl lg:flex lg:gap-6 lg:px-6 lg:py-6">
              <DesktopSidebar />
              <div className="flex-1 min-w-0 lg:rounded-[32px] lg:bg-white/55 lg:backdrop-blur-xs lg:shadow-[0_12px_40px_rgba(30,41,59,0.05)] lg:border lg:border-white/80 lg:overflow-hidden">
                {children}
              </div>
            </div>
          </div>
        </PersonaProvider>
      </body>
    </html>
  );
}