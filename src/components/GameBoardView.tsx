import { useEffect, useState } from 'react';
import { Crown, Heart, LogOut, Shield, User, Users, Zap } from 'lucide-react';
import { POINT_VALUES, type PublicUser, type RoomSnapshot, type TeamId } from '../types';
import { QuizDuellLogo } from './QuizDuellLogo';
import { QuestionModal } from './QuestionModal';

interface GameBoardViewProps {
  user: PublicUser;
  room: RoomSnapshot;
  send: (msg: Record<string, unknown>) => void;
  onLeave: () => void;
}

const CARD_PALETTES = [
  { border: 'border-rose-500/80', pill: 'bg-rose-600 text-white', glow: 'shadow-[0_0_24px_rgba(244,63,94,0.45)]' },
  { border: 'border-sky-500/80', pill: 'bg-sky-600 text-white', glow: 'shadow-[0_0_24px_rgba(14,165,233,0.45)]' },
  { border: 'border-emerald-500/80', pill: 'bg-emerald-600 text-white', glow: 'shadow-[0_0_24px_rgba(16,185,129,0.45)]' },
  { border: 'border-amber-500/80', pill: 'bg-amber-600 text-white', glow: 'shadow-[0_0_24px_rgba(245,158,11,0.45)]' },
  { border: 'border-violet-500/80', pill: 'bg-violet-600 text-white', glow: 'shadow-[0_0_24px_rgba(139,92,246,0.45)]' },
  { border: 'border-cyan-500/80', pill: 'bg-cyan-600 text-white', glow: 'shadow-[0_0_24px_rgba(6,182,212,0.45)]' },
  { border: 'border-orange-500/80', pill: 'bg-orange-600 text-white', glow: 'shadow-[0_0_24px_rgba(249,115,22,0.45)]' },
  { border: 'border-pink-500/80', pill: 'bg-pink-600 text-white', glow: 'shadow-[0_0_24px_rgba(236,72,153,0.45)]' },
];

export function GameBoardView({ user, room, send, onLeave }: GameBoardViewProps) {
  const [nowMs, setNowMs] = useState(() => Date.now());
  const clockOffsetRef = useState(() => room.serverTimeMs - Date.now())[0];

  useEffect(() => {
    const id = setInterval(() => setNowMs(Date.now() + clockOffsetRef), 150);
    return () => clearInterval(id);
  }, [clockOffsetRef]);

  const isHost = room.hostUserId === user.id;
  const me = room.members.find((m) => m.userId === user.id);
  const myActorId = !me || !me.isPlaying ? null : room.settings.mode === 'team' ? me.team : me.userId;
  const isMyTurnToPick = Boolean(
    !room.activeQuestion && myActorId && room.turnActorId === myActorId
  );

  const myLives =
    !myActorId
      ? 0
      : room.settings.mode === 'team'
        ? myActorId === 'red'
          ? room.teams.red.lives
          : room.teams.blue.lives
        : me?.lives ?? 0;

  const isBuzzOpen = Boolean(room.activeQuestion && room.activeQuestion.stage === 'buzz_open');
  const canBuzzNow = Boolean(
    isBuzzOpen &&
      myActorId &&
      myLives > 0 &&
      room.activeQuestion &&
      !room.activeQuestion.attemptedActorIds.includes(myActorId)
  );

  const playingMembers = room.members.filter((m) => m.isPlaying);
  const cellMap = new Map(room.board.map((c) => [c.key, c]));

  return (
    <div className="min-h-screen studio-bg flex flex-col justify-between p-3 sm:p-5 gap-4 overflow-x-hidden">
      {/* Top Row matching reference screenshot */}
      <header className="w-full max-w-[1440px] mx-auto grid grid-cols-12 items-start gap-3">
        {/* Top-Left: Host Box */}
        <div className="col-span-5 sm:col-span-3 flex flex-col gap-2">
          <div className="rounded-xl bg-[#070d1d]/95 border border-sky-500/35 px-4 py-3 flex flex-col items-center gap-1.5 shadow-lg">
            <Crown className="w-5 h-5 text-amber-400" />
            <span className="text-xs text-slate-400 font-medium">Host</span>
            <span className="px-4 py-1 rounded-full bg-gradient-to-b from-[#b81436] to-[#7c0a22] text-white text-xs sm:text-sm font-bold tracking-wide truncate max-w-full">
              {room.hostName}
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="font-mono text-slate-400">Code {room.code}</span>
            {isHost && (
              <>
                <button
                  type="button"
                  onClick={() => send({ type: 'game:end_now' })}
                  className="text-rose-300 hover:text-rose-200 underline cursor-pointer"
                >
                  Beenden
                </button>
                <button
                  type="button"
                  onClick={() => send({ type: 'game:return_lobby' })}
                  className="text-sky-300 hover:text-sky-200 underline cursor-pointer"
                >
                  Lobby
                </button>
              </>
            )}
            <button
              type="button"
              onClick={onLeave}
              className="inline-flex items-center gap-1 text-slate-400 hover:text-white cursor-pointer"
            >
              <LogOut className="w-3 h-3" />
              Raus
            </button>
          </div>
        </div>

        {/* Top-Center: Logo */}
        <div className="col-span-2 sm:col-span-6 flex flex-col items-center justify-center pt-1">
          <div className="hidden sm:block">
            <QuizDuellLogo size="md" />
          </div>
          <div className="sm:hidden">
            <QuizDuellLogo size="sm" />
          </div>
          {room.lastEventBanner && !room.activeQuestion && (
            <p
              className={`mt-1 text-xs sm:text-sm font-medium text-center ${
                room.lastEventBanner.tone === 'success'
                  ? 'text-emerald-300'
                  : room.lastEventBanner.tone === 'error'
                    ? 'text-rose-300'
                    : 'text-sky-200'
              }`}
            >
              {room.lastEventBanner.text}
            </p>
          )}
        </div>

        {/* Top-Right: BUZZ button + Turn indicator capsule */}
        <div className="col-span-5 sm:col-span-3 flex flex-col items-end gap-2.5">
          <button
            type="button"
            disabled={!canBuzzNow}
            onClick={() => send({ type: 'game:buzz' })}
            aria-label="Buzzer drücken"
            className={`w-16 h-16 sm:w-20 sm:h-20 rounded-full flex flex-col items-center justify-center font-extrabold select-none transition-all ${
              isBuzzOpen
                ? canBuzzNow
                  ? 'buzz-active text-white cursor-pointer'
                  : 'bg-rose-900/70 border-2 border-rose-500/60 text-rose-200 cursor-not-allowed'
                : 'buzz-inactive cursor-default'
            }`}
          >
            <Zap className={`w-6 h-6 sm:w-7 sm:h-7 ${isBuzzOpen ? 'fill-white' : ''}`} />
            <span className="text-xs sm:text-sm tracking-wider leading-none mt-0.5">BUZZ</span>
          </button>

          <div className="w-full max-w-[230px] rounded-full bg-[#09162e]/95 border border-sky-400/50 shadow-[0_0_20px_rgba(56,189,248,0.2)] px-4 py-2 flex items-center justify-center gap-2.5">
            {room.settings.mode === 'team' ? (
              <Users className="w-4 h-4 text-sky-300 shrink-0" />
            ) : (
              <User className="w-4 h-4 text-sky-300 shrink-0" />
            )}
            <span className="text-xs sm:text-sm font-bold text-white truncate">
              {room.turnActorLabel ? `${room.turnActorLabel} ist dran` : 'Runde läuft'}
            </span>
          </div>
        </div>
      </header>

      {/* Center: 6 Categories × 4 Point Rows Board */}
      <main className="w-full max-w-[1440px] mx-auto flex-1 flex flex-col justify-center">
        {isMyTurnToPick && (
          <p className="text-center text-sm font-semibold text-sky-200 mb-2">
            Du bist dran! Wähle eine Kategorie und Punktzahl.
          </p>
        )}

        <div className="overflow-x-auto pb-1">
          <div
            className="grid gap-2.5 sm:gap-3 min-w-[680px]"
            style={{
              gridTemplateColumns: `repeat(${Math.max(1, room.categories.length)}, minmax(0, 1fr))`,
            }}
          >
            {/* Category Headers (Crimson Red) */}
            {room.categories.map((cat) => (
              <div
                key={cat.id}
                className="cat-tile rounded-xl px-2 py-3.5 sm:py-4 flex items-center justify-center text-center"
              >
                <span className="text-xs sm:text-sm md:text-base font-extrabold uppercase tracking-wide text-white leading-tight line-clamp-2">
                  {cat.name}
                </span>
              </div>
            ))}

            {/* Point Rows: 100, 200, 300, 500 */}
            {POINT_VALUES.map((pts) =>
              room.categories.map((cat) => {
                const key = `${cat.id}_${pts}`;
                const cell = cellMap.get(key);
                const used = !cell || cell.used;
                return (
                  <button
                    key={key}
                    type="button"
                    disabled={used || !isMyTurnToPick}
                    onClick={() => send({ type: 'game:pick_cell', cellKey: key })}
                    className={`rounded-xl py-4 sm:py-5 md:py-6 flex flex-col items-center justify-center font-display italic font-extrabold text-2xl sm:text-3xl md:text-4xl tabular-nums leading-none ${
                      used
                        ? 'point-tile-used cursor-default'
                        : isMyTurnToPick
                          ? 'point-tile text-amber-50 cursor-pointer'
                          : 'point-tile text-amber-50/90 cursor-default opacity-90'
                    }`}
                  >
                    <span>{used ? (cell?.solvedByLabel ? '✓' : '–') : pts}</span>
                    {used && cell?.solvedByLabel && (
                      <span className="font-sans not-italic text-[11px] font-medium text-slate-400 mt-1 truncate max-w-[90%]">
                        {cell.solvedByLabel}
                      </span>
                    )}
                  </button>
                );
              })
            )}
          </div>
        </div>
      </main>

      {/* Bottom: Players or Teams Row matching reference screenshot */}
      <footer className="w-full max-w-[1440px] mx-auto">
        {room.settings.mode === 'team' ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {(['red', 'blue'] as TeamId[]).map((teamId) => {
              const team = room.teams[teamId];
              const isRed = teamId === 'red';
              const isTurn = room.turnActorId === teamId;
              const tMembers = room.members.filter((m) => m.isPlaying && m.team === teamId);
              const eliminated = team.lives <= 0;
              return (
                <div
                  key={teamId}
                  className={`rounded-2xl bg-[#0a1326]/95 border-2 p-4 flex flex-col items-center justify-between gap-2.5 transition-all ${
                    isRed ? 'border-rose-500/80' : 'border-sky-500/80'
                  } ${
                    isTurn
                      ? isRed
                        ? 'shadow-[0_0_28px_rgba(244,63,94,0.45)] -translate-y-0.5'
                        : 'shadow-[0_0_28px_rgba(56,189,248,0.45)] -translate-y-0.5'
                      : ''
                  } ${eliminated ? 'opacity-50' : ''}`}
                >
                  <div className="w-full flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1" title={`${team.lives} von ${team.maxLives} Leben`}>
                      {Array.from({ length: team.maxLives }).map((_, i) => (
                        <Heart
                          key={i}
                          className={`w-4 h-4 ${
                            i < team.lives
                              ? 'text-rose-400 fill-rose-500'
                              : 'text-slate-700'
                          }`}
                        />
                      ))}
                    </div>
                    <div
                      className={`flex items-center gap-1 text-xs font-semibold ${
                        team.challengeAvailable ? 'text-amber-300' : 'text-slate-600 line-through'
                      }`}
                    >
                      <Shield className="w-3.5 h-3.5" />
                      <span>Challenge</span>
                    </div>
                  </div>

                  <div className="text-center">
                    <div className="font-display font-extrabold text-3xl sm:text-4xl text-white tabular-nums leading-none">
                      {team.score} <span className="text-base font-sans font-semibold text-slate-400">PTS</span>
                    </div>
                    <p className="text-xs text-slate-300 mt-1.5">
                      {tMembers.map((m) => m.name).join(' · ')}
                    </p>
                  </div>

                  <div
                    className={`w-full py-1.5 px-4 rounded-full text-center text-sm font-bold tracking-wide text-white ${
                      isRed ? 'bg-rose-600' : 'bg-sky-600'
                    }`}
                  >
                    {team.name}
                    {isTurn ? ' · DRAN' : ''}
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <div
            className="grid gap-2.5 sm:gap-3"
            style={{
              gridTemplateColumns: `repeat(${Math.min(Math.max(2, playingMembers.length), 8)}, minmax(120px, 1fr))`,
            }}
          >
            {playingMembers.map((m) => {
              const palette = CARD_PALETTES[m.colorIndex % CARD_PALETTES.length];
              const isTurn = room.turnActorId === m.userId;
              const eliminated = m.lives <= 0;
              return (
                <div
                  key={m.userId}
                  className={`rounded-xl bg-[#0a1326]/95 border-2 p-3 flex flex-col items-center justify-between gap-2 transition-all ${palette.border} ${
                    isTurn ? `${palette.glow} -translate-y-0.5` : ''
                  } ${eliminated ? 'opacity-45' : ''}`}
                >
                  <div className="w-full flex items-center justify-between gap-1">
                    <div className="flex items-center gap-0.5" title={`${m.lives}/${m.maxLives} Leben`}>
                      {Array.from({ length: Math.min(m.maxLives, 5) }).map((_, i) => (
                        <Heart
                          key={i}
                          className={`w-3.5 h-3.5 ${
                            i < m.lives ? 'text-rose-400 fill-rose-500' : 'text-slate-700'
                          }`}
                        />
                      ))}
                    </div>
                    <Shield
                      className={`w-3.5 h-3.5 ${
                        m.challengeAvailable ? 'text-amber-300' : 'text-slate-700'
                      }`}
                    />
                  </div>

                  <div className="flex flex-col items-center gap-0.5 py-1">
                    <User className="w-6 h-6 text-slate-300" />
                    <span className="font-display font-extrabold text-2xl sm:text-3xl text-white tabular-nums leading-none">
                      {m.score}
                    </span>
                  </div>

                  <div
                    className={`w-full py-1 px-2 rounded-full text-center text-xs sm:text-sm font-bold truncate ${palette.pill}`}
                  >
                    {m.name}
                    {isTurn ? ' · DRAN' : ''}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </footer>

      {/* Active Question Popup */}
      <QuestionModal user={user} room={room} nowMs={nowMs} send={send} />
    </div>
  );
}
