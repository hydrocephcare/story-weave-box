import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import Link from "next/link";
import { SiteHeader } from "@/components/SiteHeader";
import { siteUrl } from "@/lib/site";
import "./globals.css";

const description = "Check basic issues on your AI-built website and get clear prompts to fix them.";

export const metadata: Metadata = {
  metadataBase: siteUrl ? new URL(siteUrl) : undefined,
  title: { default: "ShipWatch: a clear first check for AI-built websites", template: "%s · ShipWatch" },
  description,
  openGraph: { title: "ShipWatch", description, type: "website", siteName: "ShipWatch" },
  twitter: { card: "summary", title: "ShipWatch", description },
};

export const viewport: Viewport = { themeColor: "#176B5B" };

const footerLinks = [
  { href: "/how-it-works", label: "How it works" },
  { href: "/checks", label: "What we check" },
  { href: "/report/example", label: "Example report" },
  { href: "/privacy", label: "Privacy" },
];

export default function RootLayout({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <html lang="en">
      <body>
        <a href="#content" className="skip-link">Skip to content</a>
        <SiteHeader />
        <div id="content">{children}</div>
        <footer className="border-t border-slate-200 bg-white">
          <div className="mx-auto flex max-w-6xl flex-col gap-5 px-5 py-8 text-sm sm:px-8 md:flex-row md:items-center md:justify-between">
            <nav aria-label="Footer">
              <ul className="flex flex-wrap gap-x-5 gap-y-2">
                {footerLinks.map((link) => (
                  <li key={link.href}><Link href={link.href} className="text-muted hover:text-ink">{link.label}</Link></li>
                ))}
              </ul>
            </nav>
            <div className="text-xs leading-5 text-muted md:text-right">
              <p>© {new Date().getFullYear()} ShipWatch</p>
              <p>Basic checks only. Your site is never changed by a scan.</p>
            </div>
          </div>
        </footer>
      </body>
    </html>
  );
}
