import type { Metadata, Viewport } from 'next';

import './globals.css';

export const metadata: Metadata = {
  title: 'singalong · 只对你有感觉 | 跟唱练习',
  description:
    '流行歌跟唱教学 Demo：简谱跟随高亮、0.5x–1.0x 变速不变调、原唱/伴奏无缝切换、A-B 循环。',
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
  themeColor: '#070b14',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="zh-CN">
      <body>{children}</body>
    </html>
  );
}
