import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Talk to the Yeti",
  description: "A yeti as big as a mountain is frozen around your treasure. Dodge his temper, find what he misses, and talk him round before sundown.",
};

export const viewport: Viewport = { themeColor: "#1d86d8", width: "device-width", initialScale: 1 };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
