'use client';

import { useState } from 'react';
import { Loader2, Lock } from 'lucide-react';
import { apiFetch } from '@/lib/api';

/** Revient à la page demandée, seulement si c'est une page de ce site. */
function nextPath(): string {
  const next = new URLSearchParams(window.location.search).get('next') || '/';
  return /^\/(?![/\\])/.test(next) ? next : '/';
}

export default function LoginPage() {
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSending(true);
    setError(null);
    try {
      await apiFetch('/auth/login', { method: 'POST', body: JSON.stringify({ password }) });
      window.location.assign(nextPath());
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
      setSending(false);
    }
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="mx-auto mt-16 max-w-sm space-y-4 rounded-2xl border border-studio-border bg-studio-panel p-6"
    >
      <h1 className="flex items-center gap-2 text-lg font-bold text-white">
        <Lock className="h-4 w-4 text-violet-400" />
        Connexion au studio
      </h1>
      <label className="block">
        <span className="mb-1.5 block text-xs font-semibold text-zinc-300">Mot de passe</span>
        <input
          type="password"
          autoComplete="current-password"
          autoFocus
          required
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          className="w-full rounded-xl border border-studio-border bg-studio-bg px-3.5 py-2.5 text-sm text-white focus:border-violet-500 focus:outline-none"
        />
      </label>
      {error && <p className="text-sm text-red-300">{error}</p>}
      <button
        type="submit"
        disabled={sending}
        className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-violet-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-violet-500 disabled:opacity-50"
      >
        {sending && <Loader2 className="h-4 w-4 animate-spin" />}
        Se connecter
      </button>
    </form>
  );
}
