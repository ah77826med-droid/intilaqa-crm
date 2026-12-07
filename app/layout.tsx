import type { Metadata, Viewport } from "next";
import "./globals.css";
export const metadata: Metadata = {
  title: "INTILAQA CRM | مجموعة إنطلاقة",
  description: "نظام إدارة العملاء والمبيعات العقارية",
  manifest: "/manifest.json",
  applicationName: "INTILAQA CRM"
};
export const viewport: Viewport = {
  themeColor: "#0b1730",
  width: "device-width",
  initialScale: 1
};
export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="ar" dir="rtl"><body>{children}</body></html>;
}
