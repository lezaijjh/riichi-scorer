import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import { Toaster } from "@/components/ui/sonner";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "立直麻将算分器",
  description: "拍照识别手牌自动算番，三人/四人麻将多设备同步记分。",
  appleWebApp: { capable: true, title: "麻将算分", statusBarStyle: "default" },
  icons: { icon: "/icon.svg" },
};

export const viewport: Viewport = {
  themeColor: "#1f6f52",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="zh-CN" className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}>
      <body className="flex min-h-full flex-col">
        {children}
        <footer className="mt-auto border-t px-4 pt-4 pb-28 text-center text-xs text-muted-foreground">
          本程序以 AGPL-3.0 开源。
          <a
            href="https://github.com/lezaijjh/riichi-scorer"
            className="ml-1 underline underline-offset-4 hover:text-foreground"
          >
            获取源码
          </a>
        </footer>
        <Toaster position="top-center" richColors />
      </body>
    </html>
  );
}
