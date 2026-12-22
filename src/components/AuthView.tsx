import { useState, type FormEvent } from 'react';
import { LogIn, UserPlus } from 'lucide-react';
import type { PublicUser } from '../types';
import { apiFetch } from '../lib/api';
import { QuizDuellLogo } from './QuizDuellLogo';

interface AuthViewProps {
  hasAdmin: boolean;
  banNotice?: string | null;
  onAuthenticated: (user: PublicUser, activeRoomCode: string | null, openReportCount?: number) => void;
}

export function AuthView({ hasAdmin, banNotice, onAuthenticated }: AuthViewProps) {
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [name, setName] = useState('');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);

    if (mode === 'login') {
      const res = await apiFetch<{ user: PublicUser; activeRoomCode: string | null; openReportCount?: number }>('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({ username, password }),
      });
      setSubmitting(false);
      if (!res.ok) {
        setError(res.error);
        return;
      }
      onAuthenticated(res.data.user, res.data.activeRoomCode, res.data.openReportCount ?? 0);
    } else {
      const res = await apiFetch<{ user: PublicUser; activeRoomCode: string | null; openReportCount?: number }>('/api/auth/register', {
        method: 'POST',
        body: JSON.stringify({ name, username, password }),
      });
      setSubmitting(false);
      if (!res.ok) {
        setError(res.error);
        return;
      }
      onAuthenticated(res.data.user, res.data.activeRoomCode, res.data.openReportCount ?? 0);
    }
  }

  return (
    <div className="min-h-dvh studio-bg flex flex-col items-center justify-center px-4 py-8 sm:py-10">
      <div className="mb-6 sm:mb-8 flex flex-col items-center gap-3 anim-fade-up">
        <div className="hidden sm:block">
          <QuizDuellLogo size="lg" />
        </div>
        <div className="sm:hidden">
          <QuizDuellLogo size="md" />
        </div>
        <p className="text-slate-300 text-sm md:text-base text-center max-w-md">
          Spiele live mit Freunden im Browser – mit Buzzer, Team-Modus und Challenge-Joker.
        </p>
      </div>

      <div className="w-full max-w-md rounded-2xl bg-[#0b162c]/95 border border-sky-500/30 shadow-2xl p-5 sm:p-6 md:p-8 anim-modal-pop">
        {banNotice && (
          <div className="mb-4 rounded-xl bg-rose-950/90 border border-rose-400/70 px-4 py-3 text-sm text-rose-100 font-medium">
            {banNotice}
          </div>
        )}
        <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-[#060c1a] mb-6">
          <button
            type="button"
            onClick={() => {
              setMode('login');
              setError(null);
            }}
            className={`py-2.5 px-3 text-sm font-semibold rounded-lg transition-colors whitespace-nowrap ${
              mode === 'login'
                ? 'bg-[#1a4380] text-white'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            Anmelden
          </button>
          <button
            type="button"
            onClick={() => {
              setMode('register');
              setError(null);
            }}
            className={`py-2.5 px-3 text-sm font-semibold rounded-lg transition-colors whitespace-nowrap ${
              mode === 'register'
                ? 'bg-[#b31234] text-white'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            Account erstellen
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          {mode === 'register' && (
            <div>
              <label htmlFor="auth-name" className="block text-sm font-medium text-slate-200 mb-1.5">
                Name
              </label>
              <input
                id="auth-name"
                type="text"
                required
                minLength={2}
                maxLength={40}
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="z. B. Lukas"
                autoComplete="name"
                className="w-full rounded-xl bg-[#060c1a] border border-slate-700 focus:border-sky-400 focus:outline-none px-4 py-3 text-white placeholder-slate-500"
              />
            </div>
          )}

          <div>
            <label htmlFor="auth-username" className="block text-sm font-medium text-slate-200 mb-1.5">
              Benutzername
            </label>
            <input
              id="auth-username"
              type="text"
              required
              minLength={3}
              maxLength={28}
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder="z. B. lukas99"
              autoComplete="username"
              className="w-full rounded-xl bg-[#060c1a] border border-slate-700 focus:border-sky-400 focus:outline-none px-4 py-3 text-white placeholder-slate-500"
            />
          </div>

          <div>
            <label htmlFor="auth-password" className="block text-sm font-medium text-slate-200 mb-1.5">
              Passwort
            </label>
            <input
              id="auth-password"
              type="password"
              required
              minLength={mode === 'register' ? 6 : 1}
              maxLength={128}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder={mode === 'register' ? 'Mindestens 6 Zeichen' : 'Dein Passwort'}
              autoComplete={mode === 'register' ? 'new-password' : 'current-password'}
              className="w-full rounded-xl bg-[#060c1a] border border-slate-700 focus:border-sky-400 focus:outline-none px-4 py-3 text-white placeholder-slate-500"
            />
          </div>

          {error && (
            <div className="rounded-xl bg-rose-950/70 border border-rose-500/50 px-4 py-2.5 text-sm text-rose-200">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={submitting}
            className={`w-full flex items-center justify-center gap-2 rounded-xl py-3 px-5 text-base font-bold text-white transition-all cursor-pointer disabled:opacity-60 ${
              mode === 'register'
                ? 'bg-gradient-to-b from-[#d1193f] to-[#9b0b29] border border-[#ff4267] hover:brightness-110'
                : 'bg-gradient-to-b from-[#235ca6] to-[#13396d] border border-[#4a90e2] hover:brightness-110'
            }`}
          >
            {mode === 'login' ? (
              <>
                <LogIn className="w-4 h-4" />
                {submitting ? 'Anmeldung läuft…' : 'Anmelden'}
              </>
            ) : (
              <>
                <UserPlus className="w-4 h-4" />
                {submitting ? 'Wird erstellt…' : 'Account erstellen'}
              </>
            )}
          </button>
        </form>

        <p className="mt-5 text-xs text-slate-400 text-center leading-relaxed">
          Du bleibst in diesem Browser automatisch angemeldet.
          {!hasAdmin && ' Der allererste Account erhält automatisch Manager-Rechte. Nur „Beolerger“ erhält Founder-Rechte.'}
        </p>
      </div>
    </div>
  );
}
