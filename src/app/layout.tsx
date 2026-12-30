import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import "./globals.css";

export const metadata: Metadata = { title: "CURA | Paperfern Clinic", description: "Fictional clinic reception staging environment", robots: { index: false, follow: false } };
export const viewport: Viewport = { themeColor: "#F4F6F4", viewportFit: "cover", interactiveWidget: "resizes-content" };

const geist = localFont({ src: "./fonts/geist-latin.woff2", weight: "400 700", variable: "--font-geist", display: "swap" });
const manrope = localFont({ src: "./fonts/manrope-latin.woff2", weight: "500 750", variable: "--font-manrope", display: "swap" });

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="en" className={geist.variable + " " + manrope.variable}>
    <body><a className="skip-link" href="#main-content">Skip to content</a>{children}</body>
  </html>;
}
