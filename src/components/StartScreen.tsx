import { useState, type FormEvent } from 'react';
import { ArrowRight, Globe2, LogOut, Plus, Settings, Trophy } from 'lucide-react';
import type { PublicUser } from '../types';
import { apiFetch } from '../lib/api';
import { canViewModeration } from '../lib/roles';
import { PlayerAvatar, RoleBadgeIcon } from '../lib/avatars';
import { QuizDuellLogo } from './QuizDuellLogo';
import { SoundToggleButton } from './SoundToggleButton';
import { PublicRoomsModal } from './PublicRoomsModal';

interface StartScreenProps {
  user: PublicUser;
  activeRoomCode: string | null;
  openReportCount?: number;
  onEnterRoom: (code: string) => void;
  onOpenSettings: () => void;
  onOpenLeaderboard: () => void;
  onLogout: () => void;
  onRoomDeleted?: (code: string) => void;
}

export function StartScreen({
  user,
  activeRoomCode,
  openReportCount = 0,
  onEnterRoom,
  onOpenSettings,
  onOpenLeaderboard,
  onLogout,
  onRoomDeleted,
}: StartScreenProps) {
  const [joinCode, setJoinCode] = useState('');
  const [creating, setCreating] = useState(false);
  const [joining, setJoining] = useState(false);
  const [publicRoomsOpen, setPublicRoomsOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleCreateRoom() {
    setError(null);
    setCreating(true);
    const res = await apiFetch<{ code: string }>('/api/rooms', { method: 'POST' });
    setCreating(false);
    if (!res.ok) {
      setError(res.error);
      return;
    }
    onEnterRoom(res.data.code);
  }

  async function handleJoinRoom(e: FormEvent) {
    e.preventDefault();
    const cleaned = joinCode.replace(/\D/g, '').slice(0, 6);
    if (cleaned.length !== 6) {
      setError('Bitte gib einen gültigen 6-stelligen Raumcode ein.');
      return;
    }
    setError(null);
    setJoining(true);
    const res = await apiFetch<{ exists: boolean; code: string }>(`/api/rooms/${cleaned}`);
    setJoining(false);
    if (!res.ok) {
      setError(res.error);
      return;
    }
    onEnterRoom(res.data.code);
  }

  return (
    <div className="min-h-dvh studio-bg flex flex-col">
      <header className="w-full max-w-6xl mx-auto px-4 sm:px-5 py-3.5 sm:py-4 flex items-center justify-between gap-3 sm:gap-6">
        <div className="flex items-center gap-3 shrink-0">
          <QuizDuellLogo size="sm" />
        </div>
        <div className="flex items-center gap-2 sm:gap-3 shrink-0">
          <SoundToggleButton />
          <button
            type="button"
            onClick={onOpenLeaderboard}
            className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#0d1a33] border border-slate-700/80 hover:border-amber-400/70 text-sm font-medium text-amber-200 hover:text-amber-100 transition-colors whitespace-nowrap shrink-0 cursor-pointer min-h-[40px]"
            title="Rangliste & Statistiken"
          >
            <Trophy className="w-4 h-4 text-amber-400" />
            <span className="hidden sm:inline">Rangliste</span>
          </button>
          <button
            type="button"
            onClick={onOpenSettings}
            className="relative flex items-center gap-2 pl-1.5 pr-3 sm:pr-3.5 py-1.5 rounded-full bg-[#0d1a33] border border-slate-700/80 hover:border-sky-400/70 text-sm font-medium text-slate-100 transition-colors whitespace-nowrap shrink-0 cursor-pointer min-h-[40px]"
            title="Profil & Einstellungen"
          >
            <PlayerAvatar src={user.avatarUrl} name={user.name} size="xs" />
            <span className="hidden sm:inline max-w-[130px] truncate">{user.name}</span>
            <RoleBadgeIcon role={user.role} size="xs" />
            {!canViewModeration(user.role) && (
              <Settings className="w-3.5 h-3.5 text-sky-300 shrink-0" />
            )}
            {canViewModeration(user.role) && openReportCount > 0 && (
              <span
                className="ml-0.5 inline-flex items-center justify-center min-w-[20px] h-5 px-1.5 rounded-full bg-rose-600 text-white text-[11px] font-bold tabular-nums shadow-[0_0_10px_rgba(244,63,94,0.65)]"
                title={`${openReportCount} offene Beschwerde(n)`}
              >
                {openReportCount}
              </span>
            )}
          </button>
          <button
            type="button"
            onClick={onLogout}
            className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#0d1a33] border border-slate-700/80 hover:border-rose-400/70 text-sm font-medium text-slate-300 hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer min-h-[40px]"
            title="Abmelden"
          >
            <LogOut className="w-4 h-4" />
            <span className="hidden sm:inline">Abmelden</span>
          </button>
        </div>
      </header>

      <main className="flex-1 flex flex-col items-center justify-center px-4 pb-12 sm:pb-16 pt-2 sm:pt-4 anim-fade-up">
        <div className="mb-6 sm:mb-8 flex flex-col items-center text-center">
          <div className="hidden sm:block">
            <QuizDuellLogo size="lg" />
          </div>
          <div className="sm:hidden">
            <QuizDuellLogo size="md" />
          </div>
          <p className="mt-3 text-slate-300 text-sm sm:text-base max-w-md">
            Erstelle einen Raum für bis zu 8 Personen oder tritt mit einem 6-stelligen Code bei.
          </p>
        </div>

        {activeRoomCode && (
          <div className="w-full max-w-2xl mb-6 rounded-xl bg-sky-950/50 border border-sky-400/50 px-5 py-3.5 flex flex-wrap items-center justify-between gap-3">
            <div className="text-sm text-sky-100">
              Du bist noch in Raum <span className="font-mono font-bold tracking-widest">{activeRoomCode}</span>.
            </div>
            <button
              type="button"
              onClick={() => onEnterRoom(activeRoomCode)}
              className="px-4 py-1.5 rounded-lg bg-sky-500 hover:bg-sky-400 text-slate-950 text-sm font-bold whitespace-nowrap cursor-pointer"
            >
              Zurück in Raum
            </button>
          </div>
        )}

        <div className="w-full max-w-2xl grid grid-cols-1 md:grid-cols-2 gap-5">
          <section className="rounded-2xl bg-[#0b162c]/95 border border-rose-500/40 p-6 flex flex-col justify-between shadow-xl">
            <div>
              <h2 className="text-xl font-bold text-white mb-2">Eigenen Raum erstellen</h2>
              <p className="text-sm text-slate-300 leading-relaxed mb-6">
                Du bist der Host und wählst aus, ob du nur moderierst oder selbst mitspielst. Ab 3 Spielern ist der Team-Modus verfügbar.
              </p>
            </div>
            <button
              type="button"
              onClick={handleCreateRoom}
              disabled={creating}
              className="w-full flex items-center justify-center gap-2 rounded-xl py-3.5 px-5 cat-tile text-white font-bold text-base cursor-pointer disabled:opacity-60 hover:brightness-110 transition-all"
            >
              <Plus className="w-5 h-5" />
              {creating ? 'Raum wird erstellt…' : 'Raum erstellen'}
            </button>
          </section>

          <section className="rounded-2xl bg-[#0b162c]/95 border border-sky-500/40 p-6 flex flex-col justify-between shadow-xl">
            <div>
              <h2 className="text-xl font-bold text-white mb-2">Raum beitreten</h2>
              <p className="text-sm text-slate-300 leading-relaxed mb-4">
                Gib den 6-stelligen Code ein, den dir der Host geschickt hat.
              </p>
            </div>
            <form onSubmit={handleJoinRoom} className="space-y-3">
              <input
                type="text"
                inputMode="numeric"
                maxLength={6}
                value={joinCode}
                onChange={(e) => {
                  setJoinCode(e.target.value.replace(/\D/g, '').slice(0, 6));
                  setError(null);
                }}
                placeholder="123456"
                aria-label="6-stelliger Raumcode"
                className="w-full rounded-xl bg-[#060c1a] border border-slate-600 focus:border-sky-400 focus:outline-none px-4 py-3 text-center font-mono text-2xl font-bold tracking-[0.35em] text-white placeholder-slate-600"
              />
              <button
                type="submit"
                disabled={joining || joinCode.length !== 6}
                className="w-full flex items-center justify-center gap-2 rounded-xl py-3 px-5 point-tile text-white font-bold text-base cursor-pointer disabled:opacity-50"
              >
                <span>{joining ? 'Prüfe Code…' : 'Beitreten'}</span>
                <ArrowRight className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => setPublicRoomsOpen(true)}
                className="w-full flex items-center justify-center gap-2 rounded-xl py-2.5 px-5 bg-[#060c1a] border border-sky-400/50 hover:border-sky-300 hover:bg-sky-950/45 text-sky-100 font-semibold text-sm cursor-pointer transition-colors min-h-[44px]"
              >
                <Globe2 className="w-4 h-4 text-sky-400" />
                <span>Öffentliche Räume</span>
              </button>
            </form>
          </section>
        </div>

        {error && (
          <div className="mt-5 w-full max-w-2xl rounded-xl bg-rose-950/75 border border-rose-500/50 px-4 py-3 text-sm text-rose-200 text-center">
            {error}
          </div>
        )}
      </main>

      {publicRoomsOpen && (
        <PublicRoomsModal
          userRole={user.role}
          onClose={() => setPublicRoomsOpen(false)}
          onJoinRoom={(code) => onEnterRoom(code)}
          onRoomDeleted={onRoomDeleted}
        />
      )}
    </div>
  );
}
