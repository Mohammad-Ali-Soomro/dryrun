import type { Metadata, Viewport } from "next";
import { Caveat, Inter, JetBrains_Mono, Noto_Nastaliq_Urdu } from "next/font/google";
import { MotionRoot } from "@/components/ui/MotionRoot";
import { PwaRegistrar } from "@/components/ui/PwaRegistrar";
import "./globals.css";

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-inter",
  display: "swap",
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ["latin"],
  variable: "--font-jetbrains-mono",
  display: "swap",
});

const caveat = Caveat({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-caveat",
  display: "swap",
});

const notoNastaliqUrdu = Noto_Nastaliq_Urdu({
  subsets: ["arabic"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-nastaliq-urdu",
  display: "swap",
});

export const metadata: Metadata = {
  title: "DryRun — Urdu AI Tutor & Exam Whiteboard",
  description:
    "Exam-focused AI tutor for CS and AI undergraduates. Speaks Pakistani Urdu with English technical terms while writing step by step on a shared paper board.",
  manifest: "/manifest.webmanifest",
  appleWebApp: {
    capable: true,
    statusBarStyle: "black-translucent",
    title: "DryRun",
  },
  icons: {
    icon: [
      { url: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { url: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
    ],
    apple: [{ url: "/icons/apple-touch-icon.png", sizes: "180x180", type: "image/png" }],
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#0F1115",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`${inter.variable} ${jetbrainsMono.variable} ${caveat.variable} ${notoNastaliqUrdu.variable} dark`}
    >
      <body className="min-h-screen bg-[var(--chrome)] font-sans text-[var(--text)] antialiased selection:bg-[var(--accent-lime)] selection:text-[var(--chrome)]">
        <MotionRoot>
          {children}
          <PwaRegistrar />
        </MotionRoot>
      </body>
    </html>
  );
}
