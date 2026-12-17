import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Blanket Run",
  description: "Post, claim and deliver blanket bundles for winter donation volunteers",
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
