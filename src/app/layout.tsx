import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "TokenGuard AI — AI Usage Governance",
  description:
    "Track, control, and limit token/cost usage across AI providers and coding agents.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="font-sans">{children}</body>
    </html>
  );
}
