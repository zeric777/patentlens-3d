import type { Metadata } from "next";
import "./globals.css";
import { Header } from "@/components/Header";

export const metadata: Metadata = {
  title: "PatentLens 3D · 以图搜美国专利 + 3D 原理演示",
  description: "上传产品照片或机械草图，检索相似美国专利，并在浏览器中交互式查看专利原理 3D 演示模型。",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="zh-CN" className="h-full antialiased">
      <body className="min-h-full flex flex-col font-sans">
        <Header />
        <main className="flex-1 flex flex-col">{children}</main>
      </body>
    </html>
  );
}
