import type { Metadata } from 'next';
import './globals.css';
import { Navbar } from '@/components/Navbar';

export const metadata: Metadata = {
  title: 'ViraleVideoApp — Studio Vidéo Faceless IA',
  description: 'Plateforme modulaire multi-provider pour automatiser la création de vidéos virales 9:16',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="fr" className="dark">
      <body className="min-h-screen overflow-x-hidden bg-studio-bg text-zinc-100 antialiased">
        <Navbar />
        <main className="mx-auto max-w-7xl px-3 py-4 sm:px-6 sm:py-6 lg:px-8">{children}</main>
      </body>
    </html>
  );
}
