import { Heart, LogOut, RotateCcw, Trophy } from 'lucide-react';
import type { PublicUser, RoomSnapshot } from '../types';
import { PlayerAvatar, RoleBadgeIcon } from '../lib/avatars';
import { QuizDuellLogo } from './QuizDuellLogo';

interface GameOverViewProps {
  user: PublicUser;
  room: RoomSnapshot;
  send: (msg: Record<string, unknown>) => void;
  onOpenLeaderboard: () => void;
  onLeave: () => void;
}

export function GameOverView({ user, room, send, onOpenLeaderboard, onLeave }: GameOverViewProps) {
  const isHost = room.hostUserId === user.id;
  const winner = room.rankings[0];

  return (
    <div className="min-h-dvh studio-bg flex flex-col items-center justify-center px-4 py-8 sm:py-10">
      <div className="mb-5 sm:mb-6">
        <QuizDuellLogo size="md" />
      </div>

      <div className="w-full max-w-2xl rounded-2xl bg-[#0b162c]/95 border border-sky-400/40 shadow-2xl p-5 sm:p-8 space-y-5 sm:space-y-6 anim-modal-pop">
        <div className="text-center space-y-2">
          <Trophy className="w-11 h-11 sm:w-12 sm:h-12 text-amber-400 mx-auto anim-verdict-pop" />
          <h1 className="text-2xl sm:text-3xl font-extrabold text-white">
            {winner ? `${winner.label} gewinnt!` : 'Spiel beendet'}
          </h1>
          <p className="text-sm text-slate-300">
            Endstand nach Raum {room.code}
          </p>
        </div>

        <div className="divide-y divide-slate-800/80 border-y border-slate-800/80">
          {room.rankings.map((entry, idx) => (
            <div
              key={entry.actorId}
              className="flex items-center justify-between gap-3 sm:gap-4 py-3.5"
            >
              <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
                <span
                  className={`w-7 h-7 sm:w-8 sm:h-8 rounded-full flex items-center justify-center font-bold text-xs sm:text-sm tabular-nums shrink-0 ${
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
                <div className="flex -space-x-2 shrink-0">
                  {(entry.memberAvatarUrls ?? []).slice(0, 4).map((url, i) => (
                    <PlayerAvatar
                      key={`${entry.actorId}-av-${i}`}
                      src={url}
                      name={entry.memberNames[i]}
                      size="xs"
                      className="ring-2 ring-[#0b162c]"
                    />
                  ))}
                </div>
                <div className="min-w-0">
                  <p className="font-bold text-white text-sm sm:text-base flex items-center gap-1.5 min-w-0">
                    <span className="truncate">{entry.label}</span>
                    {entry.memberNames.length === 1 && (
                      <RoleBadgeIcon role={entry.memberRoles?.[0]} size="xs" />
                    )}
                  </p>
                  {entry.memberNames.length > 1 && (
                    <p className="text-xs text-slate-400 truncate">
                      {entry.memberNames.join(', ')}
                    </p>
                  )}
                </div>
              </div>

              <div className="flex items-center gap-4 shrink-0">
                <span className="inline-flex items-center gap-1 text-xs text-rose-300 tabular-nums">
                  <Heart className="w-3.5 h-3.5 fill-rose-500 text-rose-500" />
                  {entry.lives}/{entry.maxLives}
                </span>
                <span className="font-display font-extrabold text-2xl text-white tabular-nums">
                  {entry.score} <span className="font-sans text-xs text-slate-400 font-semibold">PTS</span>
                </span>
              </div>
            </div>
          ))}
        </div>

        <div className="flex flex-wrap items-center justify-center gap-3">
          {isHost && (
            <button
              type="button"
              onClick={() => send({ type: 'game:return_lobby' })}
              className="inline-flex items-center gap-2 px-6 py-3 rounded-xl cat-tile text-white font-bold cursor-pointer hover:brightness-110 transition-all"
            >
              <RotateCcw className="w-4 h-4" />
              Neue Runde in der Lobby
            </button>
          )}
          <button
            type="button"
            onClick={onOpenLeaderboard}
            className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-[#071126] border border-amber-500/50 hover:border-amber-400 text-amber-200 font-semibold cursor-pointer"
          >
            <Trophy className="w-4 h-4 text-amber-400" />
            Rangliste
          </button>
          <button
            type="button"
            onClick={onLeave}
            className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-[#071126] border border-slate-600 hover:border-sky-400 text-slate-100 font-semibold cursor-pointer"
          >
            <LogOut className="w-4 h-4" />
            Zum Startscreen
          </button>
        </div>
      </div>
    </div>
  );
}
