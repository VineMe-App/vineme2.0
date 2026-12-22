import type { Metadata } from "next";
import { SiteAnalytics } from "@/components/analytics/SiteAnalytics";
import localFont from "next/font/local";
import { AnalyticsConsent } from "@/components/analytics/AnalyticsConsent";
import EntryModal from "@/components/shared/EntryModal";
import Navbar from "@/components/shared/Navbar";
import "./globals.css";

// Nunito variable (SIL OFL 1.1, latin subset), from the `@fontsource-variable/nunito`
// npm package. Self-hosted so the build never fetches Google Fonts: that fetch and
// its Turbopack build cache made Vercel builds fail at random (#582).
const nunito = localFont({
  src: "./fonts/nunito/NunitoVF-latin.woff2",
  variable: "--font-nunito",
  weight: "200 1000",
  display: "swap",
});

export const metadata: Metadata = {
  title: "VineMe",
  description: "Helping UK churches connect people into small groups.",
  icons: {
    icon: "/icon.png",
    shortcut: "/icon.png",
    apple: "/icon.png",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`${nunito.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col bg-white text-brand-dark">
        <Navbar />
        <main className="flex-1">{children}</main>
        <EntryModal />
        <AnalyticsConsent />
        <SiteAnalytics />
      </body>
    </html>
  );
}
