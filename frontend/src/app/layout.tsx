import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "MedCBME — Encrypted Clinical Competency & NMC CBME Platform",
  description:
    "Encrypted, ML-assisted clinical diagnostic evaluation and academic tracking aligned with NMC CBME (2024–2026) and NExT Step 1 / Step 2.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className="min-h-screen bg-slate-50 text-slate-900 antialiased selection:bg-teal-100 selection:text-teal-900">
        {children}
      </body>
    </html>
  );
}
