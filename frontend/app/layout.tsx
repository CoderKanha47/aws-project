import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Blanket Run",
  description: "Open blanket bundles for winter donation volunteers",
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
