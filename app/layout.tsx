import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "岐黄学伴 · 自适应中医学习导师",
  description: "从证候到方药，循证而学，知方有度。",
  icons: {
    icon: "/favicon.svg",
    shortcut: "/favicon.svg",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="zh-CN">
      <body>{children}</body>
    </html>
  );
}
