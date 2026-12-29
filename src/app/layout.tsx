import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = { title: "CURA | Paperfern Clinic", description: "Fictional clinic reception staging environment", robots: { index: false, follow: false } };

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="en"><body>{children}</body></html>;
}
