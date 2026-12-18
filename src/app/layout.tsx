import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "DayBloom — Your day. Your goals. Your growth.",
  description:
    "Personalized daily routine management, productivity tracking, accountability, and performance analytics platform.",
  applicationName: "DayBloom",
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: "DayBloom",
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#FCE4EF",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" suppressHydrationWarning className="h-full antialiased">
      <body className="min-h-full bg-[var(--background)] text-[var(--foreground)]">
        {children}
      </body>
    </html>
  );
}
