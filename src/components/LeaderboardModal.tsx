import { useEffect, useState } from 'react';
import { BarChart3, Clock, Trophy, X, Zap } from 'lucide-react';
import type { LeaderboardEntry, MatchHistoryRecord, PublicUser, UserStats } from '../types';
import { apiFetch } from '../lib/api';
import { PlayerAvatar, RoleBadgeIcon } from '../lib/avatars';

interface LeaderboardModalProps {
  user: PublicUser;
  onClose: () => void;
}

interface LeaderboardResponse {
  leaderboard: LeaderboardEntry[];
  myStats: UserStats;
  recentMatches: MatchHistoryRecord[];
}

type LeaderboardTab = 'ranking' | 'me' | 'history';

function formatMatchDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleString('de-DE', {
    day: '2-digit',
    month: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function LeaderboardModal({ user, onClose }: LeaderboardModalProps) {
  const [tab, setTab] = useState<LeaderboardTab>('ranking');
  const [data, setData] = useState<LeaderboardResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    apiFetch<LeaderboardResponse>('/api/leaderboard').then((res) => {
      if (cancelled) return;
      setLoading(false);
      if (!res.ok) {
        setError(res.error);
        return;
      }
      setData(res.data);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const myStats = data?.myStats;
  const totalAnswers = myStats ? myStats.questionsCorrect + myStats.questionsWrong : 0;
  const myAccuracy =
    totalAnswers > 0 && myStats ? Math.round((myStats.questionsCorrect / totalAnswers) * 100) : 0;
  const myWinRate =
    myStats && myStats.gamesPlayed > 0
      ? Math.round((myStats.gamesWon / myStats.gamesPlayed) * 100)
      : 0;

  return (
    <div
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-3 sm:p-5 anim-fade-up"
      role="dialog"
      aria-modal="true"
      aria-label="Bestenliste und Statistiken"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-3xl max-h-[88dvh] rounded-2xl bg-[#0b162c] border border-sky-400/40 shadow-2xl flex flex-col overflow-hidden anim-modal-pop">
        {/* Header */}
        <div className="px-4 sm:px-6 py-4 border-b border-slate-800/90 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <Trophy className="w-5 h-5 text-amber-400 shrink-0" />
            <h2 className="text-lg sm:text-xl font-extrabold text-white truncate">
              Rangliste & Statistiken
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Schließen"
            className="w-9 h-9 rounded-lg bg-[#071126] border border-slate-700 hover:border-sky-400 text-slate-300 hover:text-white flex items-center justify-center cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Tabs */}
        <div className="px-4 sm:px-6 pt-3 pb-2 border-b border-slate-800/80 flex items-center gap-1.5 overflow-x-auto shrink-0">
          <button
            type="button"
            onClick={() => setTab('ranking')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-sm font-bold whitespace-nowrap cursor-pointer transition-colors ${
              tab === 'ranking'
                ? 'bg-[#1a4380] text-white'
                : 'text-slate-400 hover:text-white hover:bg-slate-800/60'
            }`}
          >
            <Trophy className="w-4 h-4" />
            Bestenliste
          </button>
          <button
            type="button"
            onClick={() => setTab('me')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-sm font-bold whitespace-nowrap cursor-pointer transition-colors ${
              tab === 'me'
                ? 'bg-[#1a4380] text-white'
                : 'text-slate-400 hover:text-white hover:bg-slate-800/60'
            }`}
          >
            <BarChart3 className="w-4 h-4" />
            Meine Statistik
          </button>
          <button
            type="button"
            onClick={() => setTab('history')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-sm font-bold whitespace-nowrap cursor-pointer transition-colors ${
              tab === 'history'
                ? 'bg-[#1a4380] text-white'
                : 'text-slate-400 hover:text-white hover:bg-slate-800/60'
            }`}
          >
            <Clock className="w-4 h-4" />
            Verlauf
          </button>
        </div>

        {/* Content */}
        <div className="flex-1 overflow-y-auto px-4 sm:px-6 py-4">
          {loading && (
            <div className="py-12 text-center text-slate-400 text-sm">Lade Statistiken…</div>
          )}

          {!loading && error && (
            <div className="rounded-xl bg-rose-950/60 border border-rose-500/40 px-4 py-3 text-sm text-rose-200">
              {error}
            </div>
          )}

          {!loading && !error && data && tab === 'ranking' && (
            <div>
              {data.leaderboard.length === 0 ? (
                <div className="py-12 text-center text-slate-400 text-sm">
                  Noch keine abgeschlossenen Runden vorhanden. Spielt eine Runde, um auf der Bestenliste zu erscheinen!
                </div>
              ) : (
                <div className="divide-y divide-slate-800/80">
                  {data.leaderboard.map((entry, idx) => {
                    const isMe = entry.userId === user.id;
                    return (
                      <div
                        key={entry.userId}
                        className={`flex items-center justify-between gap-3 py-3 px-2 rounded-xl ${
                          isMe ? 'bg-sky-950/35 border border-sky-500/30 my-1' : ''
                        }`}
                      >
                        <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
                          <span
                            className={`w-7 h-7 rounded-full flex items-center justify-center font-bold text-xs tabular-nums shrink-0 ${
                              idx === 0
                                ? 'bg-amber-400 text-slate-950'
                                : idx === 1
                                  ? 'bg-slate-300 text-slate-950'
                                  : idx === 2
                                    ? 'bg-orange-700 text-white'
                                    : 'bg-slate-800 text-slate-300'
                            }`}
                          >
                            {idx + 1}
                          </span>
                          <PlayerAvatar src={entry.avatarUrl} name={entry.name} size="xs" />
                          <div className="min-w-0">
                            <p className="font-bold text-white text-sm flex items-center gap-1.5 min-w-0">
                              <span className="truncate">{entry.name}</span>
                              <RoleBadgeIcon role={entry.role} size="xs" />
                              {isMe && (
                                <span className="text-[10px] font-semibold uppercase tracking-wide text-sky-300 shrink-0">
                                  Du
                                </span>
                              )}
                            </p>
                            <p className="text-[11px] text-slate-400 tabular-nums">
                              {entry.gamesPlayed} Spiele · {entry.winRate}% Sieg · {entry.accuracy}% Treffer
                            </p>
                          </div>
                        </div>

                        <div className="text-right shrink-0">
                          <p className="text-sm sm:text-base font-extrabold text-amber-300 tabular-nums">
                            {entry.gamesWon} {entry.gamesWon === 1 ? 'Sieg' : 'Siege'}
                          </p>
                          <p className="text-[11px] text-slate-400 tabular-nums">
                            {entry.totalPoints} PTS · Rekord {entry.highScore}
                          </p>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {!loading && !error && myStats && tab === 'me' && (
            <div className="space-y-4">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <StatCard label="Spiele" value={String(myStats.gamesPlayed)} />
                <StatCard label="Siege" value={String(myStats.gamesWon)} accent="amber" />
                <StatCard label="Siegquote" value={`${myWinRate}%`} accent="sky" />
                <StatCard label="Rekord" value={`${myStats.highScore} PTS`} accent="emerald" />
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <StatCard label="Gesamtpunkte" value={String(myStats.totalPoints)} />
                <StatCard label="Trefferquote" value={`${myAccuracy}%`} accent="sky" />
                <StatCard
                  label="Richtig / Falsch"
                  value={`${myStats.questionsCorrect} / ${myStats.questionsWrong}`}
                />
                <StatCard
                  label="Abgestaubt (Buzz)"
                  value={String(myStats.stealsWon)}
                  accent="rose"
                />
              </div>

              <div className="rounded-xl bg-[#071126] border border-slate-800 p-4 flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2 text-sm text-slate-300">
                  <Zap className="w-4 h-4 text-amber-400 shrink-0" />
                  <span>Challenge-Joker Bilanz</span>
                </div>
                <div className="text-sm font-bold tabular-nums flex items-center gap-4">
                  <span className="text-emerald-300">{myStats.challengesWon} gewonnen</span>
                  <span className="text-rose-300">{myStats.challengesLost} verloren</span>
                </div>
              </div>
            </div>
          )}

          {!loading && !error && data && tab === 'history' && (
            <div className="space-y-3">
              {data.recentMatches.length === 0 ? (
                <div className="py-12 text-center text-slate-400 text-sm">
                  Noch keine abgeschlossenen Spiele gespeichert.
                </div>
              ) : (
                data.recentMatches.map((match) => (
                  <div
                    key={match.id}
                    className="rounded-xl bg-[#071126] border border-slate-800/90 p-3.5 sm:p-4 space-y-2.5"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <div className="flex items-center gap-2 text-slate-300 font-semibold">
                        <span className="font-mono text-sky-300 tracking-wider">#{match.roomCode}</span>
                        <span>·</span>
                        <span>{match.mode === 'team' ? 'Team vs Team' : 'Jeder gegen jeden'}</span>
                      </div>
                      <span className="text-slate-500 tabular-nums">
                        {formatMatchDate(match.playedAt)}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      {match.rankings.slice(0, 4).map((r, i) => (
                        <div
                          key={`${match.id}-${r.actorId}`}
                          className={`flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs border ${
                            i === 0
                              ? 'bg-amber-950/35 border-amber-500/40 text-amber-200 font-bold'
                              : 'bg-[#0b162c] border-slate-800 text-slate-300'
                          }`}
                        >
                          <span className="tabular-nums font-bold">{i + 1}.</span>
                          <span className="truncate max-w-[140px]">{r.label}</span>
                          <span className="tabular-nums opacity-80">{r.score}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                ))
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function StatCard({
  label,
  value,
  accent,
}: {
  label: string;
  value: string;
  accent?: 'amber' | 'sky' | 'emerald' | 'rose';
}) {
  const valueClass =
    accent === 'amber'
      ? 'text-amber-300'
      : accent === 'sky'
        ? 'text-sky-300'
        : accent === 'emerald'
          ? 'text-emerald-300'
          : accent === 'rose'
            ? 'text-rose-300'
            : 'text-white';
  return (
    <div className="rounded-xl bg-[#071126] border border-slate-800 p-3.5 text-center">
      <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">{label}</p>
      <p className={`mt-1 text-xl font-extrabold tabular-nums ${valueClass}`}>{value}</p>
    </div>
  );
}
