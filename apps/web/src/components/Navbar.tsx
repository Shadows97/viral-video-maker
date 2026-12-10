'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Clapperboard, LayoutDashboard, LogOut, PlusCircle, Settings2, Sparkles } from 'lucide-react';
import { apiFetch } from '@/lib/api';

export function Navbar() {
  const pathname = usePathname();

  if (pathname === '/login') return null;

  async function handleLogout() {
    await apiFetch('/auth/logout', { method: 'POST' }).catch(() => undefined);
    window.location.assign('/login');
  }

  const navItems = [
    { href: '/', label: 'Mes vidéos', icon: LayoutDashboard },
    { href: '/new', label: 'Trouver une idée', icon: Sparkles },
    { href: '/settings', label: 'Réglages', icon: Settings2 },
  ];

  return (
    <header className="sticky top-0 z-40 border-b border-studio-border bg-studio-bg/90 backdrop-blur">
      <div className="mx-auto flex h-14 max-w-7xl items-center justify-between gap-2 px-3 sm:h-16 sm:px-6 lg:px-8">
        <Link href="/" className="flex min-w-0 items-center gap-2 font-semibold tracking-tight text-white sm:gap-2.5">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-violet-500 to-fuchsia-600 shadow-lg shadow-violet-500/20 sm:h-9 sm:w-9">
            <Clapperboard className="h-4 w-4 text-white sm:h-5 sm:w-5" />
          </div>
          <div className="flex min-w-0 flex-col leading-none">
            <span className="truncate text-sm font-bold sm:text-base">ViraleVideoApp</span>
            <span className="hidden text-[11px] font-medium text-violet-400 sm:block">
              Créateur de vidéos courtes
            </span>
          </div>
        </Link>

        <nav className="flex shrink-0 items-center gap-1 sm:gap-2">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = item.href === '/' ? pathname === '/' : pathname.startsWith(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                title={item.label}
                aria-label={item.label}
                className={`flex items-center gap-2 rounded-lg px-2.5 py-2 text-sm font-medium transition sm:px-3 ${
                  active
                    ? 'bg-violet-600/20 text-violet-300 ring-1 ring-violet-500/40'
                    : 'text-zinc-400 hover:bg-studio-card hover:text-zinc-100'
                }`}
              >
                <Icon className="h-4 w-4" />
                <span className="hidden sm:inline">{item.label}</span>
              </Link>
            );
          })}

          <Link
            href="/new"
            title="Créer une vidéo"
            aria-label="Créer une vidéo"
            className="ml-1 inline-flex items-center gap-1.5 rounded-lg bg-violet-600 px-2.5 py-2 text-sm font-semibold text-white shadow-md shadow-violet-600/25 transition hover:bg-violet-500 sm:ml-2 sm:px-3.5"
          >
            <PlusCircle className="h-4 w-4" />
            <span className="hidden md:inline">Créer une vidéo</span>
          </Link>

          <button
            type="button"
            onClick={handleLogout}
            title="Se déconnecter"
            aria-label="Se déconnecter"
            className="rounded-lg px-2.5 py-2 text-zinc-400 transition hover:bg-studio-card hover:text-zinc-100"
          >
            <LogOut className="h-4 w-4" />
          </button>
        </nav>
      </div>
    </header>
  );
}
