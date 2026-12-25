import type { Metadata, Viewport } from "next";
import { Suspense } from "react";
import { Geist, Geist_Mono } from "next/font/google";
import { Header } from "@/components/Header";
import { Tour, TourButton } from "@/components/Tour";
import { APP_NAME, APP_TAGLINE } from "@/lib/config";
import "./globals.css";

const geistSans = Geist({ variable: "--font-geist-sans", subsets: ["latin"] });
const geistMono = Geist_Mono({ variable: "--font-geist-mono", subsets: ["latin"] });

export const metadata: Metadata = {
  title: { default: `${APP_NAME} — ${APP_TAGLINE}`, template: `%s · ${APP_NAME}` },
  description: "Track stocks, indices and your portfolio with live quotes and charts.",
  appleWebApp: { capable: true, title: "Markets", statusBarStyle: "black" },
};

export const viewport: Viewport = { themeColor: "#0a0d13" };

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}>
      <body className="flex min-h-full flex-col">
        <Header />
        <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6">{children}</main>
        <footer className="border-t border-line">
          <div className="mx-auto max-w-7xl space-y-2 px-4 py-5 text-xs leading-relaxed text-faint sm:px-6">
            <p>
              <span className="font-medium text-muted">
                {APP_NAME} · {APP_TAGLINE}.
              </span>{" "}
              New here? <TourButton />
            </p>
            <p>
              Quotes come from public market data and may be delayed by 15 minutes or more depending
              on the exchange. For information only — not investment advice.
            </p>
            <p>
              Created by the great Aryan in under an hour with best friend Claude and over 8 million
              tokens.
            </p>
          </div>
        </footer>
        <Suspense fallback={null}>
          <Tour />
        </Suspense>
      </body>
    </html>
  );
}
