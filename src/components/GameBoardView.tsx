import { useEffect, useRef, useState } from 'react';
import { Crown, Heart, LogOut, Shield, User, Users, Zap } from 'lucide-react';
import { POINT_VALUES, type PublicUser, type RoomMember, type RoomSnapshot, type TeamId } from '../types';
import { PlayerAvatar, RoleBadgeIcon } from '../lib/avatars';
import { playSound } from '../lib/sound';
import { QuizDuellLogo } from './QuizDuellLogo';
import { QuestionModal } from './QuestionModal';
import { PlayerActionModal } from './PlayerActionModal';
import { ConfirmModal } from './ConfirmModal';
import { SoundToggleButton } from './SoundToggleButton';

interface GameBoardViewProps {
  user: PublicUser;
  room: RoomSnapshot;
  send: (msg: Record<string, unknown>) => void;
  onLeave: () => void;
  onToast?: (msg: string, tone?: 'error' | 'success' | 'info') => void;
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

export function GameBoardView({ user, room, send, onLeave, onToast }: GameBoardViewProps) {
  const clockOffsetRef = useRef<number>(room.serverTimeMs - Date.now());
  const lastTickSecRef = useRef<string | null>(null);
  const [nowMs, setNowMs] = useState<number>(() => room.serverTimeMs);
  const [selectedMember, setSelectedMember] = useState<RoomMember | null>(null);
  const [confirmEndOpen, setConfirmEndOpen] = useState(false);
  const [optimisticBuzzKey, setOptimisticBuzzKey] = useState<string | null>(null);

  // Keep client-server clock offset synced on every incoming snapshot
  useEffect(() => {
    clockOffsetRef.current = room.serverTimeMs - Date.now();
    setNowMs(room.serverTimeMs);
  }, [room.serverTimeMs]);

  // Only run smooth 100ms tick loop while a question deadline is actively counting down
  const hasActiveDeadline = Boolean(room.activeQuestion?.deadlineMs);
  useEffect(() => {
    if (!hasActiveDeadline) return;
    setNowMs(Date.now() + clockOffsetRef.current);
    const id = setInterval(() => setNowMs(Date.now() + clockOffsetRef.current), 100);
    return () => clearInterval(id);
  }, [hasActiveDeadline]);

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
  const buzzTurnKey = room.activeQuestion
    ? `${room.activeQuestion.cellKey}:${room.activeQuestion.attemptedActorIds.length}`
    : null;
  const buzzLockedLocally = Boolean(buzzTurnKey && optimisticBuzzKey === buzzTurnKey);

  useEffect(() => {
    if (!isBuzzOpen) {
      setOptimisticBuzzKey(null);
    }
  }, [isBuzzOpen, buzzTurnKey]);

  const canBuzzNow = Boolean(
    isBuzzOpen &&
      myActorId &&
      myLives > 0 &&
      room.activeQuestion &&
      !room.activeQuestion.attemptedActorIds.includes(myActorId) &&
      !buzzLockedLocally
  );

  // Spacebar shortcut to buzz when buzzer is open (never hijacks typing in inputs)
  useEffect(() => {
    if (!canBuzzNow || !buzzTurnKey) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code !== 'Space' || e.repeat) return;
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName?.toLowerCase();
      if (tag === 'input' || tag === 'textarea' || tag === 'select' || target?.isContentEditable) {
        return;
      }
      e.preventDefault();
      setOptimisticBuzzKey(buzzTurnKey);
      send({ type: 'game:buzz' });
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [canBuzzNow, buzzTurnKey, send]);

  // Subtle countdown tick cue during the last 5 seconds of answering or buzz window
  useEffect(() => {
    const aq = room.activeQuestion;
    if (!aq || !aq.deadlineMs || (aq.stage !== 'answering' && aq.stage !== 'buzz_open')) {
      lastTickSecRef.current = null;
      return;
    }
    const sec = Math.ceil((aq.deadlineMs - nowMs) / 1000);
    if (sec >= 1 && sec <= 5) {
      const tickKey = `${aq.cellKey}:${aq.stage}:${aq.actorId}:${sec}`;
      if (lastTickSecRef.current !== tickKey) {
        lastTickSecRef.current = tickKey;
        playSound('tick');
      }
    }
  }, [room.activeQuestion, nowMs]);

  const playingMembers = room.members.filter((m) => m.isPlaying);
  const cellMap = new Map(room.board.map((c) => [c.key, c]));

  const desktopPlayerCols = Math.min(Math.max(2, playingMembers.length), 8);

  return (
    <div className="min-h-dvh studio-bg flex flex-col justify-between p-2.5 sm:p-4 lg:p-5 gap-3 sm:gap-4 overflow-x-hidden">
      {/* Top Row: Responsive layout (compact 2-row on phones, classic 3-col TV header on lg+) */}
      <header className="w-full max-w-[1440px] mx-auto grid grid-cols-2 lg:grid-cols-12 items-start gap-2.5 sm:gap-3">
        {/* Top-Left: Host Box */}
        <div className="col-span-1 lg:col-span-3 flex flex-col gap-1.5 order-1">
          <button
            type="button"
            disabled={isHost}
            onClick={() => {
              const hostMember = room.members.find((m) => m.userId === room.hostUserId);
              if (hostMember && hostMember.userId !== user.id) {
                setSelectedMember(hostMember);
              }
            }}
            className={`rounded-xl bg-[#070d1d]/95 border border-sky-500/35 px-3 sm:px-4 py-2.5 sm:py-3 flex flex-col items-center gap-1.5 shadow-lg text-center ${
              !isHost ? 'hover:border-sky-400/70 cursor-pointer' : 'cursor-default'
            }`}
            title={!isHost ? 'Host melden' : undefined}
          >
            <div className="flex items-center gap-1.5">
              <PlayerAvatar src={room.hostAvatarUrl} name={room.hostName} size="sm" />
              <Crown className="w-4 h-4 text-amber-400 shrink-0" />
            </div>
            <span className="px-3 py-0.5 rounded-full bg-gradient-to-b from-[#b81436] to-[#7c0a22] text-white text-xs sm:text-sm font-bold tracking-wide inline-flex items-center gap-1 max-w-full">
              <span className="truncate">{room.hostName}</span>
              <RoleBadgeIcon role={room.hostRole} size="xs" className="text-amber-200 drop-shadow-none" />
            </span>
          </button>
          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[11px] sm:text-xs px-0.5">
            <span className="font-mono text-slate-400">Code {room.code}</span>
            {isHost && (
              <>
                <button
                  type="button"
                  onClick={() => setConfirmEndOpen(true)}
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
            <SoundToggleButton className="min-h-[28px] min-w-[28px] p-1" />
          </div>
        </div>

        {/* Top-Center: Logo (drops below on phones so it's never squished) */}
        <div className="col-span-2 lg:col-span-6 flex flex-col items-center justify-center order-3 lg:order-2 pt-0 lg:pt-1">
          <div className="hidden lg:block">
            <QuizDuellLogo size="md" />
          </div>
          <div className="lg:hidden">
            <QuizDuellLogo size="sm" />
          </div>
          {room.lastEventBanner && !room.activeQuestion && (
            <p
              key={room.lastEventBanner.id}
              className={`mt-1.5 px-3 py-1 rounded-full border text-xs sm:text-sm font-semibold text-center anim-fade-up ${
                room.lastEventBanner.tone === 'success'
                  ? 'bg-emerald-950/60 border-emerald-400/40 text-emerald-200'
                  : room.lastEventBanner.tone === 'error'
                    ? 'bg-rose-950/60 border-rose-400/40 text-rose-200'
                    : 'bg-sky-950/60 border-sky-400/40 text-sky-100'
              }`}
            >
              {room.lastEventBanner.text}
            </p>
          )}
        </div>

        {/* Top-Right: BUZZ button + Turn indicator capsule */}
        <div className="col-span-1 lg:col-span-3 flex flex-col items-end gap-2 order-2 lg:order-3">
          <button
            type="button"
            disabled={!canBuzzNow}
            onClick={() => {
              if (!canBuzzNow || !buzzTurnKey) return;
              setOptimisticBuzzKey(buzzTurnKey);
              send({ type: 'game:buzz' });
            }}
            aria-label="Buzzer drücken"
            className={`w-16 h-16 sm:w-20 sm:h-20 rounded-full flex flex-col items-center justify-center font-extrabold select-none transition-all ${
              isBuzzOpen
                ? canBuzzNow
                  ? 'buzz-active text-white cursor-pointer'
                  : 'bg-rose-900/70 border-2 border-rose-500/60 text-rose-200 cursor-not-allowed'
                : 'buzz-inactive cursor-default'
            }`}
          >
            <Zap className={`w-5 h-5 sm:w-7 sm:h-7 ${isBuzzOpen ? 'fill-white' : ''}`} />
            <span className="text-[11px] sm:text-sm tracking-wider leading-none mt-0.5">BUZZ</span>
          </button>

          <div className="w-full max-w-[230px] rounded-full bg-[#09162e]/95 border border-sky-400/50 shadow-[0_0_20px_rgba(56,189,248,0.2)] px-3 sm:px-4 py-1.5 sm:py-2 flex items-center justify-center gap-2">
            {room.settings.mode === 'team' ? (
              <Users className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-sky-300 shrink-0" />
            ) : (
              <User className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-sky-300 shrink-0" />
            )}
            <span className="text-[11px] sm:text-sm font-bold text-white truncate">
              {room.turnActorLabel ? `${room.turnActorLabel} ist dran` : 'Runde läuft'}
            </span>
          </div>
        </div>
      </header>

      {/* Center: Responsive Board (No horizontal scroll or zoom required!) */}
      <main className="w-full max-w-[1440px] mx-auto flex-1 flex flex-col justify-center">
        {isMyTurnToPick && (
          <p className="text-center text-xs sm:text-sm font-semibold text-sky-200 mb-2 anim-fade-up">
            Du bist dran! Wähle eine Kategorie und Punktzahl.
          </p>
        )}

        {/* Phone & iPad Portrait: Stacked Category Cards (2 cols on phone, 3 cols on md) */}
        <div className="grid grid-cols-2 md:grid-cols-3 gap-2.5 sm:gap-3 lg:hidden">
          {room.categories.map((cat) => (
            <div key={cat.id} className="flex flex-col gap-1.5">
              <div
                className={`cat-tile rounded-xl px-2 py-2.5 flex flex-col items-center justify-center text-center min-h-[48px] ${
                  cat.pickedByTeam === 'red'
                    ? 'border-t-2 border-t-rose-400'
                    : cat.pickedByTeam === 'blue'
                      ? 'border-t-2 border-t-sky-400'
                      : ''
                }`}
              >
                <span className="text-xs sm:text-sm font-extrabold uppercase tracking-wide text-white leading-tight line-clamp-2">
                  {cat.name}
                </span>
                {cat.pickedByTeam && (
                  <span
                    className={`mt-0.5 text-[10px] font-bold tracking-wide ${
                      cat.pickedByTeam === 'red' ? 'text-rose-200' : 'text-sky-200'
                    }`}
                  >
                    {cat.pickedByTeam === 'red' ? room.teams.red.name : room.teams.blue.name}
                  </span>
                )}
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                {POINT_VALUES.map((pts) => {
                  const key = `${cat.id}_${pts}`;
                  const cell = cellMap.get(key);
                  const used = !cell || cell.used;
                  return (
                    <button
                      key={key}
                      type="button"
                      disabled={used || !isMyTurnToPick}
                      onClick={() => send({ type: 'game:pick_cell', cellKey: key })}
                      className={`rounded-lg py-3 min-h-[52px] flex flex-col items-center justify-center font-display italic font-extrabold text-xl sm:text-2xl tabular-nums leading-none ${
                        used
                          ? 'point-tile-used cursor-default'
                          : isMyTurnToPick
                            ? 'point-tile text-amber-50 cursor-pointer'
                            : 'point-tile text-amber-50/90 cursor-default opacity-90'
                      }`}
                    >
                      <span>{used ? (cell?.solvedByLabel ? '✓' : '–') : pts}</span>
                      {used && cell?.solvedByLabel && (
                        <span className="font-sans not-italic text-[9px] font-medium text-slate-400 mt-0.5 truncate max-w-[90%]">
                          {cell.solvedByLabel}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </div>

        {/* Desktop & iPad Landscape (lg+): Classic 6-Category × 4-Tier TV Board */}
        <div
          className="hidden lg:grid gap-3"
          style={{
            gridTemplateColumns: `repeat(${Math.max(1, room.categories.length)}, minmax(0, 1fr))`,
          }}
        >
          {room.categories.map((cat) => (
            <div
              key={cat.id}
              className={`cat-tile rounded-xl px-2 py-4 flex flex-col items-center justify-center text-center ${
                cat.pickedByTeam === 'red'
                  ? 'border-t-[3px] border-t-rose-400'
                  : cat.pickedByTeam === 'blue'
                    ? 'border-t-[3px] border-t-sky-400'
                    : ''
              }`}
            >
              <span className="text-sm xl:text-base font-extrabold uppercase tracking-wide text-white leading-tight line-clamp-2">
                {cat.name}
              </span>
              {cat.pickedByTeam && (
                <span
                  className={`mt-1 text-[10px] font-bold tracking-wide ${
                    cat.pickedByTeam === 'red' ? 'text-rose-200' : 'text-sky-200'
                  }`}
                >
                  {cat.pickedByTeam === 'red' ? room.teams.red.name : room.teams.blue.name}
                </span>
              )}
            </div>
          ))}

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
                  className={`rounded-xl py-5 xl:py-6 flex flex-col items-center justify-center font-display italic font-extrabold text-3xl xl:text-4xl tabular-nums leading-none ${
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
      </main>

      {/* Bottom: Players or Teams Row (responsive wrapping on phones/iPads) */}
      <footer className="w-full max-w-[1440px] mx-auto">
        {room.settings.mode === 'team' ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4">
            {(['red', 'blue'] as TeamId[]).map((teamId) => {
              const team = room.teams[teamId];
              const isRed = teamId === 'red';
              const isTurn = room.turnActorId === teamId;
              const tMembers = room.members.filter((m) => m.isPlaying && m.team === teamId);
              const eliminated = team.lives <= 0;
              return (
                <div
                  key={teamId}
                  className={`rounded-2xl bg-[#0a1326]/95 border-2 p-3 sm:p-4 flex flex-col items-center justify-between gap-2 transition-all ${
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
                    <div className="flex items-center gap-0.5" title={`${team.lives} von ${team.maxLives} Leben`}>
                      {Array.from({ length: team.maxLives }).map((_, i) => (
                        <Heart
                          key={i}
                          className={`w-3.5 h-3.5 sm:w-4 sm:h-4 ${
                            i < team.lives ? 'text-rose-400 fill-rose-500' : 'text-slate-700'
                          }`}
                        />
                      ))}
                    </div>
                    <div
                      className={`flex items-center gap-1 text-[11px] sm:text-xs font-semibold ${
                        team.challengeAvailable ? 'text-amber-300' : 'text-slate-600 line-through'
                      }`}
                    >
                      <Shield className="w-3.5 h-3.5" />
                      <span>Challenge</span>
                    </div>
                  </div>

                  <div className="flex flex-col items-center gap-1.5">
                    <div className="font-display font-extrabold text-3xl sm:text-4xl text-white tabular-nums leading-none">
                      {team.score} <span className="text-sm sm:text-base font-sans font-semibold text-slate-400">PTS</span>
                    </div>
                    <div className="flex flex-wrap items-center justify-center gap-1.5">
                      {tMembers.map((m) => {
                        const isOther = m.userId !== user.id;
                        return (
                          <button
                            key={m.userId}
                            type="button"
                            disabled={!isOther}
                            onClick={() => isOther && setSelectedMember(m)}
                            className={`inline-flex items-center gap-1 text-[11px] sm:text-xs text-slate-300 rounded-full pr-1.5 py-0.5 transition-colors ${
                              isOther ? 'hover:bg-slate-800/80 hover:text-white cursor-pointer' : 'cursor-default'
                            }`}
                            title={isOther ? `${m.name} melden` : undefined}
                          >
                            <PlayerAvatar src={m.avatarUrl} name={m.name} size="xs" />
                            <span className="max-w-[80px] truncate">{m.name}</span>
                            <RoleBadgeIcon role={m.role} size="xs" />
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div
                    className={`w-full py-1.5 px-4 rounded-full text-center text-xs sm:text-sm font-bold tracking-wide text-white ${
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
            className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2 sm:gap-3 lg:grid-cols-[var(--lg-cols)]"
            style={
              {
                '--lg-cols': `repeat(${desktopPlayerCols}, minmax(0, 1fr))`,
              } as React.CSSProperties
            }
          >
            {playingMembers.map((m) => {
              const palette = CARD_PALETTES[m.colorIndex % CARD_PALETTES.length];
              const isTurn = room.turnActorId === m.userId;
              const eliminated = m.lives <= 0;
              const isOther = m.userId !== user.id;
              return (
                <button
                  key={m.userId}
                  type="button"
                  disabled={!isOther}
                  onClick={() => isOther && setSelectedMember(m)}
                  title={isOther ? `${m.name} melden` : undefined}
                  className={`rounded-xl bg-[#0a1326]/95 border-2 p-2.5 sm:p-3 flex flex-col items-center justify-between gap-1.5 sm:gap-2 transition-all text-center ${palette.border} ${
                    isTurn ? `${palette.glow} -translate-y-0.5` : ''
                  } ${eliminated ? 'opacity-45' : ''} ${
                    isOther ? 'hover:brightness-110 cursor-pointer' : 'cursor-default'
                  }`}
                >
                  <div className="w-full flex items-center justify-between gap-1">
                    <div className="flex items-center gap-0.5" title={`${m.lives}/${m.maxLives} Leben`}>
                      {Array.from({ length: Math.min(m.maxLives, 5) }).map((_, i) => (
                        <Heart
                          key={i}
                          className={`w-3 h-3 sm:w-3.5 sm:h-3.5 ${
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

                  <div className="flex flex-col items-center gap-1 py-0.5">
                    <PlayerAvatar src={m.avatarUrl} name={m.name} size="sm" />
                    <span className="font-display font-extrabold text-2xl sm:text-3xl text-white tabular-nums leading-none">
                      {m.score}
                    </span>
                  </div>

                  <div
                    className={`w-full py-1 px-2 rounded-full text-center text-xs font-bold inline-flex items-center justify-center gap-1 ${palette.pill}`}
                  >
                    <span className="truncate">{m.name}</span>
                    <RoleBadgeIcon role={m.role} size="xs" className="text-white drop-shadow-none" />
                    {isTurn ? ' · DRAN' : ''}
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </footer>

      {/* Active Question Popup */}
      <QuestionModal user={user} room={room} nowMs={nowMs} send={send} />

      {/* Click-to-report modal */}
      {selectedMember && (
        <PlayerActionModal
          member={selectedMember}
          roomCode={room.code}
          isHost={isHost}
          isLobby={false}
          onClose={() => setSelectedMember(null)}
          onReported={(msg) => onToast?.(msg, 'success')}
        />
      )}

      {/* Confirm ending round */}
      {confirmEndOpen && (
        <ConfirmModal
          title="Runde wirklich beenden?"
          description="Das laufende Spiel wird sofort für alle Teilnehmenden beendet und der aktuelle Punktestand als Endstand gewertet."
          confirmLabel="Ja, Runde beenden"
          onConfirm={() => {
            setConfirmEndOpen(false);
            send({ type: 'game:end_now' });
          }}
          onCancel={() => setConfirmEndOpen(false)}
        />
      )}
    </div>
  );
}
