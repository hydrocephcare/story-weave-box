import type { Metadata } from "next";
import type { ReactNode } from "react";
import Link from "next/link";
import "./globals.css";

export const metadata: Metadata = {
  title: "ShipWatch",
  description: "Check basic issues on your AI-built website and get clear prompts to fix them.",
};

export default function RootLayout({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <html lang="en">
      <body>
        <header className="border-b border-slate-200 bg-white">
          <div className="mx-auto flex max-w-6xl items-center justify-between px-5 py-4 sm:px-8">
            <Link href="/" className="flex items-center gap-2.5" aria-label="ShipWatch home">
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-brand text-lg font-bold text-white">S</span>
              <span className="text-lg font-semibold tracking-tight text-ink">ShipWatch</span>
            </Link>
            <Link href="/#check" className="text-sm font-semibold text-brand underline underline-offset-4">Check a website</Link>
          </div>
        </header>
        {children}
        <footer className="border-t border-slate-200 bg-white">
          <div className="mx-auto flex max-w-6xl flex-col gap-2 px-5 py-7 text-xs leading-5 text-muted sm:flex-row sm:items-center sm:justify-between sm:px-8">
            <span>© {new Date().getFullYear()} ShipWatch</span>
            <span>Basic checks only. Your site is never changed by a scan.</span>
          </div>
        </footer>
      </body>
    </html>
  );
}
