import type { Metadata } from 'next';
import { getDictionary } from '@/lib/content';
import './globals.css';

const copy = getDictionary('en');

export const metadata: Metadata = {
  title: `${copy.common.brandName} — ${copy.common.brandTagline}`,
  description: copy.onboarding.landing.subtitle,
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body className="min-h-screen antialiased">{children}</body>
    </html>
  );
}
