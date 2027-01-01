import type { Metadata, Viewport } from "next";
import { Analytics } from "@vercel/analytics/next";
import localFont from "next/font/local";
import { AnalyticsConsent } from "@/components/analytics/AnalyticsConsent";
import EntryModal from "@/components/shared/EntryModal";
import Navbar from "@/components/shared/Navbar";
import "./globals.css";

// Allo variable, "Friendly" cut (roundness fixed at 50, Allo's default), by
// Josh Puckett, SIL OFL 1.1. Copied from the `allo-font` npm package (1.2.5).
// Self-hosted so the build never fetches a font: fetching made Vercel builds
// fail at random (#582). One file serves the website and the dashboard.
const allo = localFont({
  src: "./fonts/allo/AlloVariableFriendly.woff2",
  variable: "--font-allo",
  weight: "100 900",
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

export const viewport: Viewport = {
  colorScheme: "light dark",
};

// Dark mode follows the system setting (DESIGN.md, "Dark mode"). This runs
// before the page paints, so there is no flash of the light theme, and keeps
// the `.dark` class on <html> in step if the setting changes while open.
const colorSchemeScript = `(() => {
  const m = window.matchMedia("(prefers-color-scheme: dark)");
  const apply = () => document.documentElement.classList.toggle("dark", m.matches);
  apply();
  m.addEventListener("change", apply);
})();`;

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`${allo.variable} h-full antialiased`}
      // The script above adds `dark` before React hydrates.
      suppressHydrationWarning
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: colorSchemeScript }} />
      </head>
      <body className="min-h-full flex flex-col bg-background text-foreground">
        <Navbar />
        <main className="flex-1">{children}</main>
        <EntryModal />
        <AnalyticsConsent />
        <Analytics />
      </body>
    </html>
  );
}
