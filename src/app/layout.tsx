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
    <html lang="id" className={plusJakartaSans.variable} suppressHydrationWarning>
      <body className="font-sans antialiased transition-colors duration-300">
        <PwaRegister />
        <PersonaProvider>
          <SplashScreen />
          <div
            style={{
              backgroundColor: "var(--rt-bg)",
              color: "var(--rt-text-primary)",
            }}
            className="min-h-screen transition-colors duration-300"
          >
            <div className="mx-auto w-full max-w-md lg:max-w-6xl lg:flex lg:gap-6 lg:px-6 lg:py-6">
              <DesktopSidebar />
              <div
                style={{
                  backgroundColor: "var(--rt-surface)",
                  borderColor: "var(--rt-border)",
                }}
                className="flex-1 min-w-0 lg:rounded-[32px] lg:shadow-[0_12px_40px_rgba(30,41,59,0.08)] lg:border lg:overflow-hidden transition-colors duration-300"
              >
                {children}
              </div>
            </div>
          </div>
        </PersonaProvider>
      </body>
    </html>
  );
}