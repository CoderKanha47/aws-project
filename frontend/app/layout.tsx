import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "WarmClaim",
  description: "Coldest places first — post, claim and deliver blanket bundles for winter donation volunteers",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
