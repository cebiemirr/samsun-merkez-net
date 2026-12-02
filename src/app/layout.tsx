import type { Metadata, Viewport } from "next";

export const metadata: Metadata = {
  title: "Samsun Merkez Net | Hava Durumu, Kar ve Radar",
  description: "Samsun ve ilçeleri için canlı hava durumu, saatlik ve 7 günlük tahmin, kar takibi ve meteoroloji radarı.",
  applicationName: "Samsun Merkez Net",
  themeColor: "#0b1930",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#0b1930",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="tr">
      <body style={{ margin: 0 }}>{children}</body>
    </html>
  );
}
