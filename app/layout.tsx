import type { Metadata } from "next";
import localFont from "next/font/local";
import { SiteHeader, PRODUCT_NAME } from "@/components/site-header";
import "./globals.css";

// Fonts come from npm (@fontsource), so the build needs no network.
const brand = localFont({
  src: "../node_modules/@fontsource-variable/ibm-plex-sans/files/ibm-plex-sans-latin-wght-normal.woff2",
  variable: "--font-brand",
  weight: "100 700",
  display: "swap",
});

const mono = localFont({
  src: [
    { path: "../node_modules/@fontsource/ibm-plex-mono/files/ibm-plex-mono-latin-400-normal.woff2", weight: "400" },
    { path: "../node_modules/@fontsource/ibm-plex-mono/files/ibm-plex-mono-latin-500-normal.woff2", weight: "500" },
  ],
  variable: "--font-plex-mono",
  display: "swap",
});

export const metadata: Metadata = {
  title: `${PRODUCT_NAME} | Customer and order sync to your CRM`,
  description: "Demo: new customers and orders reach your CRM by themselves, once, with failures you can see and resend.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en-GB" className={`${brand.variable} ${mono.variable} h-full antialiased`}>
      <body className="flex min-h-full flex-col bg-ground text-text">
        <SiteHeader />
        <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 sm:px-6 sm:py-8">{children}</main>
        <footer className="border-t border-border px-4 py-5 text-center text-xs text-muted">
          Prototype with sample data. The sample app resets when the server restarts.
        </footer>
      </body>
    </html>
  );
}
