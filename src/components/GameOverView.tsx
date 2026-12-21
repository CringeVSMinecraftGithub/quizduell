import { Heart, LogOut, RotateCcw, Trophy } from 'lucide-react';
import type { PublicUser, RoomSnapshot } from '../types';
import { QuizDuellLogo } from './QuizDuellLogo';

interface GameOverViewProps {
  user: PublicUser;
  room: RoomSnapshot;
  send: (msg: Record<string, unknown>) => void;
  onLeave: () => void;
}

export function GameOverView({ user, room, send, onLeave }: GameOverViewProps) {
  const isHost = room.hostUserId === user.id;
  const winner = room.rankings[0];

  return (
    <div className="min-h-screen studio-bg flex flex-col items-center justify-center px-4 py-10">
      <div className="mb-6">
        <QuizDuellLogo size="md" />
      </div>

      <div className="w-full max-w-2xl rounded-2xl bg-[#0b162c]/95 border border-sky-400/40 shadow-2xl p-6 sm:p-8 space-y-6">
        <div className="text-center space-y-2">
          <Trophy className="w-12 h-12 text-amber-400 mx-auto" />
          <h1 className="text-3xl font-extrabold text-white">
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
              className="flex items-center justify-between gap-4 py-3.5"
            >
              <div className="flex items-center gap-3 min-w-0">
                <span
                  className={`w-8 h-8 rounded-full flex items-center justify-center font-bold text-sm tabular-nums shrink-0 ${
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
                <div className="min-w-0">
                  <p className="font-bold text-white truncate">{entry.label}</p>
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
