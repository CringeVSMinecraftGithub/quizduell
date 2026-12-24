import { useEffect, useRef, useState, type FormEvent } from 'react';
import {
  CheckCircle2,
  FastForward,
  HelpCircle,
  ImageOff,
  ShieldAlert,
  ThumbsDown,
  ThumbsUp,
  XCircle,
  Zap,
} from 'lucide-react';
import type { PublicUser, RoomSnapshot } from '../types';
import { PlayerAvatar } from '../lib/avatars';

interface QuestionModalProps {
  user: PublicUser;
  room: RoomSnapshot;
  nowMs: number;
  send: (msg: Record<string, unknown>) => void;
}

const OPTION_LETTERS = ['A', 'B', 'C', 'D'];

export function QuestionModal({ user, room, nowMs, send }: QuestionModalProps) {
  const aq = room.activeQuestion;
  const [answerInput, setAnswerInput] = useState('');
  const [imgFailed, setImgFailed] = useState(false);
  const [optimisticBuzzKey, setOptimisticBuzzKey] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const me = room.members.find((m) => m.userId === user.id);
  const myActorId = !me || !me.isPlaying ? null : room.settings.mode === 'team' ? me.team : me.userId;
  const isHost = room.hostUserId === user.id;

  const isActiveActor = Boolean(aq && myActorId && myActorId === aq.actorId);
  const isReviewer = Boolean(
    aq && aq.stage === 'challenge' && (user.id === aq.challengeReviewerUserId || isHost)
  );
  const myLives =
    !myActorId
      ? 0
      : room.settings.mode === 'team'
        ? myActorId === 'red'
          ? room.teams.red.lives
          : room.teams.blue.lives
        : me?.lives ?? 0;

  const myChallengeAvailable =
    !myActorId
      ? false
      : room.settings.mode === 'team'
        ? myActorId === 'red'
          ? room.teams.red.challengeAvailable
          : room.teams.blue.challengeAvailable
        : me?.challengeAvailable ?? false;

  const buzzTurnKey = aq ? `${aq.cellKey}:${aq.attemptedActorIds.length}` : null;
  const buzzLockedLocally = Boolean(buzzTurnKey && optimisticBuzzKey === buzzTurnKey);

  const canBuzz = Boolean(
    aq &&
      aq.stage === 'buzz_open' &&
      myActorId &&
      myLives > 0 &&
      !aq.attemptedActorIds.includes(myActorId) &&
      !buzzLockedLocally
  );

  const canChallengeInBuzz = Boolean(
    aq &&
      aq.stage === 'buzz_open' &&
      aq.canChallengeLastWrong &&
      myActorId &&
      aq.lastWrongActorId === myActorId &&
      myChallengeAvailable
  );

  const isMultipleChoice = Boolean(aq?.options && aq.options.length >= 2);
  const wrongAnswerSet = new Set((aq?.wrongAnswers ?? []).map((s) => s.toLowerCase()));

  // Clear input whenever a new answering turn starts (e.g. after buzz steal)
  useEffect(() => {
    setAnswerInput('');
    if (aq?.stage === 'answering' && isActiveActor && !isMultipleChoice) {
      setTimeout(() => inputRef.current?.focus(), 60);
    }
  }, [aq?.cellKey, aq?.stage, aq?.actorId, isActiveActor, isMultipleChoice]);

  useEffect(() => {
    setImgFailed(false);
  }, [aq?.cellKey, aq?.imageUrl]);

  useEffect(() => {
    if (!aq || aq.stage !== 'buzz_open') {
      setOptimisticBuzzKey(null);
    }
  }, [aq?.stage, aq?.cellKey, aq?.attemptedActorIds.length]);

  if (!aq) return null;

  const remainingSec = aq.deadlineMs ? Math.max(0, Math.ceil((aq.deadlineMs - nowMs) / 1000)) : null;
  const totalSec =
    aq.stage === 'answering'
      ? room.settings.answerTimeSec
      : aq.stage === 'buzz_open'
        ? 12
        : aq.stage === 'wrong_review'
          ? 8.5
          : aq.stage === 'challenge_result'
            ? 2.8
            : aq.lastVerdict === 'challenge_approved'
              ? 3.8
              : 3.2;
  const progressPct = aq.deadlineMs
    ? Math.max(0, Math.min(100, ((aq.deadlineMs - nowMs) / (totalSec * 1000)) * 100))
    : 0;

  const isChallengeApproved = aq.stage === 'resolved' && aq.lastVerdict === 'challenge_approved';
  const isChallengeRejected = aq.stage === 'challenge_result' && aq.lastVerdict === 'challenge_rejected';
  const modalMotionClass =
    aq.stage === 'wrong_review' || isChallengeRejected ? 'anim-shake' : 'anim-modal-pop';

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!answerInput.trim()) return;
    send({ type: 'game:submit_answer', answer: answerInput.trim() });
  }

  function handleBuzzClick() {
    if (!canBuzz || !buzzTurnKey) return;
    setOptimisticBuzzKey(buzzTurnKey);
    send({ type: 'game:buzz' });
  }

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center p-2.5 sm:p-4 bg-[#030712]/80 backdrop-blur-sm">
      <div
        key={`${aq.cellKey}-${aq.stage === 'wrong_review' ? 'wrong' : isChallengeRejected ? 'ch-rej' : isChallengeApproved ? 'ch-ok' : 'open'}`}
        className={`relative w-full max-w-4xl max-h-[92dvh] overflow-y-auto question-modal-surface rounded-2xl p-4 sm:p-7 md:p-8 ${modalMotionClass}`}
      >
        {/* Timer bar at very top of modal */}
        {aq.deadlineMs && aq.stage !== 'challenge' && (
          <div className="absolute top-0 left-0 right-0 h-1.5 bg-slate-950/60 overflow-hidden rounded-t-2xl">
            <div
              className={`h-full transition-[width] duration-100 ease-linear ${
                isChallengeApproved || (aq.stage === 'resolved' && aq.lastWasCorrect)
                  ? 'bg-emerald-400'
                  : isChallengeRejected || aq.stage === 'buzz_open' || (remainingSec !== null && remainingSec <= 5)
                    ? 'bg-rose-400'
                    : 'bg-sky-300'
              }`}
              style={{ width: `${progressPct}%` }}
            />
          </div>
        )}

        {/* Top row inside popup */}
        <div className="flex items-center justify-between gap-2 sm:gap-4 mb-4 sm:mb-6 pt-1">
          <div className="inline-flex items-center gap-1.5 sm:gap-2 rounded-xl bg-[#071024]/95 border border-sky-400/30 px-3 sm:px-4 py-1.5 sm:py-2 text-[11px] sm:text-sm font-bold tracking-wider uppercase text-white min-w-0">
            <span className="text-sky-300 shrink-0">#</span>
            <span className="truncate">{aq.categoryName}</span>
          </div>

          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            {remainingSec !== null && aq.stage !== 'resolved' && aq.stage !== 'challenge_result' && (
              <span
                className={`font-mono text-base sm:text-xl font-bold tabular-nums ${
                  remainingSec <= 5 ? 'text-rose-300 scale-110 transition-transform' : 'text-sky-100'
                }`}
              >
                {remainingSec}s
              </span>
            )}
            <div className="inline-flex items-center gap-1 sm:gap-1.5 rounded-xl bg-[#071024]/95 border border-amber-400/60 px-3 sm:px-4 py-1 sm:py-1.5">
              <span className="font-display italic font-extrabold text-lg sm:text-2xl text-white tabular-nums leading-none">
                {aq.points}
              </span>
              <span className="text-[10px] sm:text-[11px] font-bold text-amber-200/90 uppercase tracking-wide">
                PTS
              </span>
              <Zap className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-amber-400 fill-amber-400" />
            </div>
          </div>
        </div>

        {/* Center Question Prompt + Optional Large Flag / Person Portrait */}
        <div className="text-center px-1 sm:px-6 mb-5 sm:mb-6 space-y-4 sm:space-y-5">
          <h2 className="text-xl sm:text-3xl md:text-4xl font-extrabold uppercase tracking-wide text-white leading-tight [text-wrap:balance] drop-shadow-[0_2px_10px_rgba(0,0,0,0.4)]">
            {aq.prompt}
          </h2>
          {aq.flagCode && /^[a-z]{2}$/.test(aq.flagCode) ? (
            <div className="w-full max-w-[340px] sm:max-w-[440px] md:max-w-[520px] aspect-[4/3] mx-auto rounded-2xl overflow-hidden border-2 border-sky-300/75 shadow-[0_16px_48px_rgba(0,0,0,0.62)] bg-[#060c1a]">
              <span
                className={`fi fi-${aq.flagCode} question-flag`}
                role="img"
                aria-label="Länderflagge"
              />
            </div>
          ) : aq.imageUrl ? (
            <div className="flex justify-center">
              {imgFailed ? (
                <div className="w-full max-w-[280px] sm:max-w-[320px] aspect-[4/5] rounded-2xl border-2 border-slate-600/70 bg-[#060c1a] flex flex-col items-center justify-center gap-2 text-slate-400 p-4">
                  <ImageOff className="w-10 h-10" />
                  <span className="text-xs sm:text-sm text-center">
                    Bild konnte nicht geladen werden.
                  </span>
                </div>
              ) : (
                <div className="w-full max-w-[240px] sm:max-w-[300px] md:max-w-[320px] aspect-[4/5] rounded-2xl overflow-hidden border-2 border-sky-300/75 shadow-[0_16px_48px_rgba(0,0,0,0.62)] bg-[#060c1a]">
                  <img
                    src={aq.imageUrl}
                    alt="Person auf dem Bild"
                    referrerPolicy="no-referrer"
                    onError={() => setImgFailed(true)}
                    className="w-full h-full object-cover object-top"
                  />
                </div>
              )}
            </div>
          ) : null}
        </div>

        {/* Active Player/Team badge */}
        <div className="flex justify-center mb-5 sm:mb-6">
          <div
            className={`inline-flex items-center gap-2.5 sm:gap-3 rounded-full px-4 sm:px-5 py-1.5 sm:py-2 border shadow-lg max-w-full ${
              aq.stage === 'buzz_open'
                ? 'bg-rose-950/75 border-rose-400/70'
                : 'bg-[#363d6e]/80 border-indigo-300/40'
            }`}
          >
            {aq.stage !== 'buzz_open' && (
              <div className="flex -space-x-2 shrink-0">
                {(aq.actorAvatarUrls ?? []).slice(0, 4).map((url, idx) => (
                  <PlayerAvatar
                    key={`${aq.actorId}-av-${idx}`}
                    src={url}
                    name={aq.actorAvatarNames?.[idx]}
                    size="xs"
                    className="ring-2 ring-[#0d1f44]"
                  />
                ))}
              </div>
            )}
            <span className="text-xs sm:text-sm font-bold tracking-wider sm:tracking-widest uppercase text-white truncate">
              {aq.stage === 'buzz_open'
                ? 'BUZZER OFFEN – JETZT ABSTAUBEN!'
                : aq.isSteal
                  ? `${aq.actorLabel} (BUZZER)`
                  : aq.actorLabel}
            </span>
          </div>
        </div>

        {/* Stage Body */}
        {aq.stage === 'answering' && (
          <div className="max-w-2xl mx-auto space-y-3">
            {isMultipleChoice && aq.options ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 sm:gap-3">
                {aq.options.map((opt, idx) => {
                  const eliminated = wrongAnswerSet.has(opt.toLowerCase());
                  const canPick = isActiveActor && !eliminated;
                  return (
                    <button
                      key={`${aq.cellKey}-opt-${idx}`}
                      type="button"
                      disabled={!canPick}
                      onClick={() => send({ type: 'game:submit_answer', answer: opt })}
                      className={`w-full rounded-xl px-4 py-3.5 text-left border-2 flex items-center gap-3 min-h-[54px] transition-all ${
                        eliminated
                          ? 'bg-rose-950/45 border-rose-500/40 text-rose-200/60 line-through cursor-not-allowed'
                          : isActiveActor
                            ? 'bg-[#071126]/95 border-sky-400/55 hover:border-amber-300 hover:bg-[#10254a] text-white cursor-pointer active:scale-[0.98]'
                            : 'bg-[#071126]/70 border-sky-400/25 text-sky-100/90 cursor-default'
                      }`}
                    >
                      <span
                        className={`w-8 h-8 rounded-lg flex items-center justify-center font-extrabold text-sm shrink-0 ${
                          eliminated
                            ? 'bg-rose-900/70 text-rose-300'
                            : 'bg-sky-900/80 border border-sky-400/50 text-sky-200'
                        }`}
                      >
                        {OPTION_LETTERS[idx] ?? idx + 1}
                      </span>
                      <span className="font-bold text-sm sm:text-base leading-snug break-words">
                        {opt}
                      </span>
                    </button>
                  );
                })}
              </div>
            ) : isActiveActor ? (
              <form onSubmit={handleSubmit} className="space-y-3 max-w-xl mx-auto">
                <div className="flex flex-col sm:flex-row gap-2.5">
                  <input
                    ref={inputRef}
                    type="text"
                    value={answerInput}
                    onChange={(e) => setAnswerInput(e.target.value)}
                    placeholder="Antwort hier eingeben…"
                    maxLength={180}
                    autoComplete="off"
                    className="flex-1 rounded-xl bg-[#071126]/95 border border-sky-300/60 focus:border-white focus:outline-none px-4 py-3 text-base sm:text-lg font-medium text-white placeholder-slate-400 min-h-[48px]"
                  />
                  <button
                    type="submit"
                    disabled={!answerInput.trim()}
                    className="px-6 py-3 rounded-xl cat-tile text-white font-bold text-base cursor-pointer disabled:opacity-50 whitespace-nowrap hover:brightness-110 transition-all min-h-[48px]"
                  >
                    Absenden
                  </button>
                </div>
              </form>
            ) : (
              <div className="max-w-xl mx-auto rounded-xl bg-[#071126]/65 border border-sky-300/25 px-5 py-4 text-center text-sky-100 text-sm sm:text-base">
                {aq.actorLabel} überlegt gerade…
              </div>
            )}

            {isActiveActor && (
              <div className="flex flex-col sm:flex-row items-center justify-between gap-2 pt-1 max-w-2xl mx-auto">
                <p className="text-xs text-sky-200/80 text-center sm:text-left">
                  Richtig: +{aq.points} Pkt · Falsch / Keine Ahnung: −{Math.floor(aq.points / 2)} Pkt & −1 Leben
                </p>
                <button
                  type="button"
                  onClick={() => send({ type: 'game:give_up' })}
                  className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-[#0b1833]/90 border border-slate-500/70 hover:border-rose-400 hover:text-rose-200 text-slate-200 font-semibold text-xs sm:text-sm cursor-pointer transition-colors min-h-[40px] whitespace-nowrap"
                >
                  <HelpCircle className="w-4 h-4 shrink-0" />
                  Keine Ahnung
                </button>
              </div>
            )}
          </div>
        )}

        {aq.stage === 'wrong_review' && (
          <div className="max-w-xl mx-auto space-y-4 anim-fade-up">
            <div className="rounded-xl bg-rose-950/80 border border-rose-400/70 px-4 sm:px-5 py-4 text-center space-y-1 shadow-[0_0_28px_rgba(244,63,94,0.28)]">
              <div className="flex items-center justify-center gap-2 text-rose-200 font-bold text-base sm:text-lg">
                <XCircle className="w-5 h-5 shrink-0" />
                <span>Leider falsch! (−{Math.floor(aq.points / 2)} Pkt & −1 Leben)</span>
              </div>
              {aq.lastSubmittedAnswer && (
                <p className="text-sm text-rose-100/90">
                  Antwort von {aq.lastSubmittedByName}:{' '}
                  <span className="font-bold">„{aq.lastSubmittedAnswer}“</span>
                </p>
              )}
            </div>

            <div className="flex flex-col sm:flex-row flex-wrap items-stretch sm:items-center justify-center gap-2.5 sm:gap-3">
              {isActiveActor && myChallengeAvailable && (
                <button
                  type="button"
                  onClick={() => send({ type: 'game:challenge' })}
                  className="inline-flex items-center justify-center gap-2 px-5 sm:px-6 py-3 rounded-xl bg-gradient-to-b from-amber-400 to-amber-600 text-slate-950 font-extrabold text-sm sm:text-base border border-amber-200 shadow-[0_0_24px_rgba(245,158,11,0.45)] cursor-pointer hover:brightness-110 transition-all min-h-[48px]"
                >
                  <ShieldAlert className="w-5 h-5 shrink-0" />
                  Challenge-Joker einsetzen
                </button>
              )}
              {(isActiveActor || isHost) && (
                <button
                  type="button"
                  onClick={() => send({ type: 'game:skip_wrong_review' })}
                  className="inline-flex items-center justify-center gap-1.5 px-5 py-3 rounded-xl bg-[#0b1833] border border-slate-500/70 hover:border-sky-300 text-slate-100 font-semibold text-sm cursor-pointer min-h-[48px]"
                >
                  <FastForward className="w-4 h-4 shrink-0" />
                  Weiter / Buzzer freigeben
                </button>
              )}
            </div>
          </div>
        )}

        {aq.stage === 'challenge' && (
          <div className="max-w-xl mx-auto space-y-4 anim-verdict-pop">
            <div className="rounded-xl bg-amber-950/70 border border-amber-400/70 px-4 sm:px-5 py-4 text-center space-y-1.5 shadow-[0_0_28px_rgba(245,158,11,0.28)]">
              <div className="flex items-center justify-center gap-2 text-amber-200 font-bold text-base sm:text-lg">
                <ShieldAlert className="w-5 h-5 shrink-0" />
                <span>Challenge-Prüfung</span>
              </div>
              <p className="text-sm text-amber-100">
                {aq.actorLabel} hat geantwortet:{' '}
                <span className="font-bold text-white">„{aq.lastSubmittedAnswer}“</span>
              </p>
              {isReviewer && aq.acceptedAnswersForReview && (
                <div className="mt-3 pt-3 border-t border-amber-500/30 text-xs sm:text-sm text-amber-100/95">
                  <span className="text-amber-300 font-semibold">Akzeptierte Lösungen: </span>
                  {aq.acceptedAnswersForReview.join(' · ')}
                </div>
              )}
            </div>

            {isReviewer ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => send({ type: 'game:resolve_challenge', approved: true })}
                  className="py-3.5 px-5 rounded-xl bg-emerald-600 hover:bg-emerald-500 border border-emerald-300 text-white font-bold text-sm sm:text-base cursor-pointer flex items-center justify-center gap-2 min-h-[50px] transition-all"
                >
                  <ThumbsUp className="w-5 h-5 shrink-0" />
                  Dafür (Richtig · Joker bleibt)
                </button>
                <button
                  type="button"
                  onClick={() => send({ type: 'game:resolve_challenge', approved: false })}
                  className="py-3.5 px-5 rounded-xl bg-rose-700 hover:bg-rose-600 border border-rose-300 text-white font-bold text-sm sm:text-base cursor-pointer flex items-center justify-center gap-2 min-h-[50px] transition-all"
                >
                  <ThumbsDown className="w-5 h-5 shrink-0" />
                  Dagegen (Falsch · Joker weg)
                </button>
              </div>
            ) : (
              <p className="text-center text-sm text-sky-100">
                Warte auf Entscheidung von <span className="font-bold">{aq.challengeReviewerName}</span>…
              </p>
            )}
          </div>
        )}

        {/* Prominent Host Challenge Rejected Verdict */}
        {isChallengeRejected && (
          <div className="max-w-xl mx-auto anim-verdict-pop">
            <div className="rounded-2xl bg-gradient-to-b from-rose-700/95 to-rose-950/95 border-2 border-rose-300 px-5 py-6 text-center space-y-2.5 shadow-[0_0_50px_rgba(244,63,94,0.65)]">
              <div className="w-14 h-14 mx-auto rounded-full bg-rose-500/30 border-2 border-rose-200 flex items-center justify-center text-rose-100 anim-verdict-ring">
                <ThumbsDown className="w-7 h-7" />
              </div>
              <p className="text-xl sm:text-2xl md:text-3xl font-extrabold uppercase tracking-wide text-white leading-tight">
                Host hat dagegen entschieden!
              </p>
              <p className="text-sm sm:text-base text-rose-100 font-medium">
                Challenge von <span className="font-bold text-white">{aq.actorLabel}</span> abgelehnt
                {aq.challengeVerdictBy ? ` (${aq.challengeVerdictBy})` : ''} · Joker verbraucht
              </p>
              <p className="text-xs text-rose-200/80 pt-1">
                Buzzer wird gleich freigegeben…
              </p>
            </div>
          </div>
        )}

        {aq.stage === 'buzz_open' && (
          <div className="max-w-2xl mx-auto flex flex-col items-center gap-4 anim-fade-up">
            {aq.statusMessage && (
              <div className="w-full max-w-xl rounded-xl bg-rose-950/70 border border-rose-400/55 px-4 py-3 text-center space-y-1">
                <p className="text-sm font-bold text-rose-100 flex items-center justify-center gap-1.5">
                  <XCircle className="w-4 h-4 text-rose-300 shrink-0" />
                  <span>{aq.statusMessage}</span>
                </p>
                {aq.lastSubmittedAnswer && (
                  <p className="text-xs sm:text-sm text-rose-100/85">
                    Falsch: <span className="line-through text-rose-200 font-semibold">„{aq.lastSubmittedAnswer}“</span>
                  </p>
                )}
              </div>
            )}

            {/* Show remaining Multiple Choice options muted during buzz_open */}
            {isMultipleChoice && aq.options && (
              <div className="w-full grid grid-cols-2 gap-2">
                {aq.options.map((opt, idx) => {
                  const eliminated = wrongAnswerSet.has(opt.toLowerCase());
                  return (
                    <div
                      key={`buzz-opt-${idx}`}
                      className={`rounded-lg px-3 py-2 border text-xs sm:text-sm flex items-center gap-2 ${
                        eliminated
                          ? 'bg-rose-950/40 border-rose-500/35 text-rose-200/55 line-through'
                          : 'bg-[#071126]/70 border-sky-400/25 text-sky-100/90'
                      }`}
                    >
                      <span className="font-bold text-sky-300 shrink-0">
                        {OPTION_LETTERS[idx] ?? idx + 1}:
                      </span>
                      <span className="truncate">{opt}</span>
                    </div>
                  );
                })}
              </div>
            )}

            {canBuzz ? (
              <button
                type="button"
                onClick={handleBuzzClick}
                className="w-28 h-28 sm:w-32 sm:h-32 rounded-full buzz-active flex flex-col items-center justify-center text-white font-extrabold cursor-pointer select-none"
              >
                <Zap className="w-8 h-8 sm:w-9 sm:h-9 fill-white mb-0.5" />
                <span className="tracking-wider text-base sm:text-lg">BUZZ</span>
              </button>
            ) : buzzLockedLocally ? (
              <div className="w-28 h-28 sm:w-32 sm:h-32 rounded-full bg-rose-900/80 border-2 border-rose-300 flex flex-col items-center justify-center text-rose-100 font-bold select-none">
                <Zap className="w-7 h-7 mb-0.5 animate-pulse" />
                <span className="text-xs tracking-wide uppercase">Prüfe…</span>
              </div>
            ) : (
              <div className="rounded-xl bg-[#071126]/65 border border-slate-600/50 px-5 py-3 text-sm text-slate-200 text-center">
                Andere Spieler können die Frage jetzt sofort über den roten Buzzer abstauben.
              </div>
            )}

            {canChallengeInBuzz && (
              <button
                type="button"
                onClick={() => send({ type: 'game:challenge' })}
                className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-gradient-to-b from-amber-400 to-amber-600 text-slate-950 font-extrabold text-sm border border-amber-200 shadow-[0_0_24px_rgba(245,158,11,0.45)] cursor-pointer hover:brightness-110 transition-all min-h-[44px]"
              >
                <ShieldAlert className="w-4 h-4 shrink-0" />
                Challenge-Joker einsetzen
              </button>
            )}
          </div>
        )}

        {aq.stage === 'resolved' && isChallengeApproved && (
          <div className="max-w-xl mx-auto anim-verdict-pop">
            <div className="rounded-2xl bg-gradient-to-b from-emerald-700/95 to-emerald-950/95 border-2 border-emerald-300 px-5 py-6 text-center space-y-2.5 shadow-[0_0_50px_rgba(16,185,129,0.6)]">
              <div className="w-14 h-14 mx-auto rounded-full bg-emerald-400/25 border-2 border-emerald-200 flex items-center justify-center text-emerald-100 anim-verdict-ring">
                <ThumbsUp className="w-7 h-7" />
              </div>
              <p className="text-xl sm:text-2xl md:text-3xl font-extrabold uppercase tracking-wide text-white leading-tight">
                Host hat dafür entschieden!
              </p>
              <p className="text-sm sm:text-base text-emerald-100 font-medium">
                +{aq.points} Punkte für <span className="font-bold text-white">{aq.actorLabel}</span>
                {aq.challengeVerdictBy ? ` (${aq.challengeVerdictBy})` : ''} · Joker bleibt erhalten
              </p>
              {aq.revealedAnswer && (
                <p className="text-sm sm:text-base text-emerald-50 pt-1">
                  Lösung: <span className="font-extrabold text-white">{aq.revealedAnswer}</span>
                </p>
              )}
            </div>
          </div>
        )}

        {aq.stage === 'resolved' && !isChallengeApproved && (
          <div className="max-w-xl mx-auto anim-verdict-pop">
            <div
              className={`rounded-2xl px-5 py-5 text-center border-2 space-y-1.5 ${
                aq.lastWasCorrect
                  ? 'bg-emerald-950/85 border-emerald-400/80 text-emerald-100 shadow-[0_0_36px_rgba(16,185,129,0.35)]'
                  : 'bg-[#071126]/90 border-sky-400/45 text-sky-100'
              }`}
            >
              <div className="flex items-center justify-center gap-2 font-bold text-lg sm:text-xl">
                {aq.lastWasCorrect ? (
                  <CheckCircle2 className="w-6 h-6 text-emerald-300 shrink-0" />
                ) : null}
                <span>{aq.statusMessage}</span>
              </div>
              {aq.revealedAnswer && (
                <p className="text-sm sm:text-base">
                  Lösung: <span className="font-extrabold text-white">{aq.revealedAnswer}</span>
                </p>
              )}
            </div>
          </div>
        )}

        {/* Host moderation skip control */}
        {isHost && aq.stage !== 'resolved' && aq.stage !== 'challenge_result' && (
          <div className="mt-5 sm:mt-6 flex justify-end">
            <button
              type="button"
              onClick={() => send({ type: 'game:skip_question' })}
              className="text-xs text-sky-200/75 hover:text-white underline cursor-pointer py-1"
            >
              Frage auflösen & überspringen (Host)
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
