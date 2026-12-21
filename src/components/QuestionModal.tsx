import { useEffect, useRef, useState, type FormEvent } from 'react';
import { CheckCircle2, FastForward, ShieldAlert, XCircle, Zap } from 'lucide-react';
import type { PublicUser, RoomSnapshot } from '../types';

interface QuestionModalProps {
  user: PublicUser;
  room: RoomSnapshot;
  nowMs: number;
  send: (msg: Record<string, unknown>) => void;
}

export function QuestionModal({ user, room, nowMs, send }: QuestionModalProps) {
  const aq = room.activeQuestion;
  const [answerInput, setAnswerInput] = useState('');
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

  const canBuzz = Boolean(
    aq &&
      aq.stage === 'buzz_open' &&
      myActorId &&
      myLives > 0 &&
      !aq.attemptedActorIds.includes(myActorId)
  );

  // Clear input whenever a new answering turn starts (e.g. after buzz steal)
  useEffect(() => {
    setAnswerInput('');
    if (aq?.stage === 'answering' && isActiveActor) {
      setTimeout(() => inputRef.current?.focus(), 60);
    }
  }, [aq?.cellKey, aq?.stage, aq?.actorId, isActiveActor]);

  if (!aq) return null;

  const remainingSec = aq.deadlineMs ? Math.max(0, Math.ceil((aq.deadlineMs - nowMs) / 1000)) : null;
  const totalSec =
    aq.stage === 'answering'
      ? room.settings.answerTimeSec
      : aq.stage === 'buzz_open'
        ? 12
        : aq.stage === 'wrong_review'
          ? 8.5
          : 3;
  const progressPct = aq.deadlineMs
    ? Math.max(0, Math.min(100, ((aq.deadlineMs - nowMs) / (totalSec * 1000)) * 100))
    : 0;

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!answerInput.trim()) return;
    send({ type: 'game:submit_answer', answer: answerInput.trim() });
  }

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center p-4 bg-[#030712]/78 backdrop-blur-sm">
      <div className="relative w-full max-w-4xl question-modal-surface rounded-2xl p-5 sm:p-8 overflow-hidden">
        {/* Timer bar at very top of modal */}
        {aq.deadlineMs && aq.stage !== 'resolved' && (
          <div className="absolute top-0 left-0 right-0 h-1.5 bg-slate-950/60">
            <div
              className={`h-full transition-[width] duration-150 ease-linear ${
                remainingSec !== null && remainingSec <= 5
                  ? 'bg-rose-400'
                  : aq.stage === 'buzz_open'
                    ? 'bg-rose-500'
                    : 'bg-sky-300'
              }`}
              style={{ width: `${progressPct}%` }}
            />
          </div>
        )}

        {/* Top row inside popup matching reference screenshot */}
        <div className="flex items-center justify-between gap-4 mb-6 sm:mb-8">
          <div className="inline-flex items-center gap-2 rounded-xl bg-[#071024]/95 border border-sky-400/30 px-4 py-2 text-xs sm:text-sm font-bold tracking-wider uppercase text-white">
            <span className="text-sky-300">#</span>
            <span>{aq.categoryName}</span>
          </div>

          <div className="flex items-center gap-3">
            {remainingSec !== null && aq.stage !== 'resolved' && (
              <span
                className={`font-mono text-lg sm:text-xl font-bold tabular-nums ${
                  remainingSec <= 5 ? 'text-rose-300' : 'text-sky-100'
                }`}
              >
                {remainingSec}s
              </span>
            )}
            <div className="inline-flex items-center gap-1.5 rounded-xl bg-[#071024]/95 border border-amber-400/60 px-4 py-1.5">
              <span className="font-display italic font-extrabold text-xl sm:text-2xl text-white tabular-nums leading-none">
                {aq.points}
              </span>
              <span className="text-[11px] font-bold text-amber-200/90 uppercase tracking-wide">
                PTS
              </span>
              <Zap className="w-4 h-4 text-amber-400 fill-amber-400 ml-0.5" />
            </div>
          </div>
        </div>

        {/* Center Question Prompt */}
        <div className="text-center px-2 sm:px-6 mb-6">
          <h2 className="text-2xl sm:text-3xl md:text-4xl font-extrabold uppercase tracking-wide text-white leading-tight [text-wrap:balance] drop-shadow-[0_2px_10px_rgba(0,0,0,0.4)]">
            {aq.prompt}
          </h2>
        </div>

        {/* Active Player/Team badge matching reference screenshot */}
        <div className="flex justify-center mb-7">
          <div
            className={`inline-flex items-center gap-3 rounded-full px-5 py-2 border shadow-lg ${
              aq.stage === 'buzz_open'
                ? 'bg-rose-950/75 border-rose-400/70'
                : 'bg-[#363d6e]/80 border-indigo-300/40'
            }`}
          >
            {aq.stage !== 'buzz_open' && (
              <div className="flex -space-x-2">
                {aq.actorAvatarNames.slice(0, 4).map((nm, idx) => (
                  <div
                    key={`${nm}-${idx}`}
                    className="w-8 h-8 rounded-full bg-gradient-to-br from-sky-500 to-indigo-700 border-2 border-[#0d1f44] flex items-center justify-center text-xs font-bold text-white uppercase"
                    title={nm}
                  >
                    {nm.slice(0, 2)}
                  </div>
                ))}
              </div>
            )}
            <span className="text-xs sm:text-sm font-bold tracking-widest uppercase text-white">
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
          <div className="max-w-xl mx-auto">
            {isActiveActor ? (
              <form onSubmit={handleSubmit} className="space-y-3">
                <div className="flex flex-col sm:flex-row gap-2.5">
                  <input
                    ref={inputRef}
                    type="text"
                    value={answerInput}
                    onChange={(e) => setAnswerInput(e.target.value)}
                    placeholder="Antwort hier eingeben…"
                    maxLength={180}
                    autoComplete="off"
                    className="flex-1 rounded-xl bg-[#071126]/95 border border-sky-300/60 focus:border-white focus:outline-none px-4 py-3.5 text-base sm:text-lg font-medium text-white placeholder-slate-400"
                  />
                  <button
                    type="submit"
                    disabled={!answerInput.trim()}
                    className="px-6 py-3.5 rounded-xl cat-tile text-white font-bold text-base cursor-pointer disabled:opacity-50 whitespace-nowrap hover:brightness-110 transition-all"
                  >
                    Absenden
                  </button>
                </div>
                <p className="text-xs text-sky-200/80 text-center">
                  Richtig: +{aq.points} Pkt · Falsch: −{Math.floor(aq.points / 2)} Pkt & −1 Leben
                </p>
              </form>
            ) : (
              <div className="rounded-xl bg-[#071126]/65 border border-sky-300/25 px-5 py-4 text-center text-sky-100 text-sm sm:text-base">
                {aq.actorLabel} schreibt gerade die Antwort…
              </div>
            )}
          </div>
        )}

        {aq.stage === 'wrong_review' && (
          <div className="max-w-xl mx-auto space-y-4">
            <div className="rounded-xl bg-rose-950/75 border border-rose-400/60 px-5 py-4 text-center space-y-1">
              <div className="flex items-center justify-center gap-2 text-rose-200 font-bold text-lg">
                <XCircle className="w-5 h-5" />
                <span>Leider falsch! (−{Math.floor(aq.points / 2)} Pkt & −1 Leben)</span>
              </div>
              {aq.lastSubmittedAnswer && (
                <p className="text-sm text-rose-100/90">
                  Antwort von {aq.lastSubmittedByName}:{' '}
                  <span className="font-bold">„{aq.lastSubmittedAnswer}“</span>
                </p>
              )}
            </div>

            <div className="flex flex-wrap items-center justify-center gap-3">
              {isActiveActor && myChallengeAvailable && (
                <button
                  type="button"
                  onClick={() => send({ type: 'game:challenge' })}
                  className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-gradient-to-b from-amber-400 to-amber-600 text-slate-950 font-extrabold text-base border border-amber-200 shadow-[0_0_24px_rgba(245,158,11,0.45)] cursor-pointer hover:brightness-110 transition-all"
                >
                  <ShieldAlert className="w-5 h-5" />
                  Challenge-Joker einsetzen
                </button>
              )}
              {(isActiveActor || isHost) && (
                <button
                  type="button"
                  onClick={() => send({ type: 'game:skip_wrong_review' })}
                  className="inline-flex items-center gap-1.5 px-5 py-3 rounded-xl bg-[#0b1833] border border-slate-500/70 hover:border-sky-300 text-slate-100 font-semibold text-sm cursor-pointer"
                >
                  <FastForward className="w-4 h-4" />
                  Weiter / Buzzer freigeben
                </button>
              )}
            </div>
          </div>
        )}

        {aq.stage === 'challenge' && (
          <div className="max-w-xl mx-auto space-y-4">
            <div className="rounded-xl bg-amber-950/65 border border-amber-400/60 px-5 py-4 text-center space-y-1.5">
              <div className="flex items-center justify-center gap-2 text-amber-200 font-bold text-lg">
                <ShieldAlert className="w-5 h-5" />
                <span>Challenge-Prüfung</span>
              </div>
              <p className="text-sm text-amber-100">
                {aq.actorLabel} hat geantwortet:{' '}
                <span className="font-bold text-white">„{aq.lastSubmittedAnswer}“</span>
              </p>
              {isReviewer && aq.acceptedAnswersForReview && (
                <div className="mt-3 pt-3 border-t border-amber-500/30 text-sm text-amber-100/95">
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
                  className="py-3.5 px-5 rounded-xl bg-emerald-600 hover:bg-emerald-500 border border-emerald-300 text-white font-bold text-base cursor-pointer flex items-center justify-center gap-2"
                >
                  <CheckCircle2 className="w-5 h-5" />
                  Richtig werten (Joker bleibt)
                </button>
                <button
                  type="button"
                  onClick={() => send({ type: 'game:resolve_challenge', approved: false })}
                  className="py-3.5 px-5 rounded-xl bg-rose-700 hover:bg-rose-600 border border-rose-300 text-white font-bold text-base cursor-pointer flex items-center justify-center gap-2"
                >
                  <XCircle className="w-5 h-5" />
                  Falsch werten (Joker weg)
                </button>
              </div>
            ) : (
              <p className="text-center text-sm text-sky-100">
                Warte auf Entscheidung von <span className="font-bold">{aq.challengeReviewerName}</span>…
              </p>
            )}
          </div>
        )}

        {aq.stage === 'buzz_open' && (
          <div className="max-w-xl mx-auto flex flex-col items-center gap-4">
            {aq.lastSubmittedAnswer && (
              <p className="text-sm text-sky-100/90 text-center">
                Zuletzt falsch: <span className="line-through text-rose-200">{aq.lastSubmittedAnswer}</span>
              </p>
            )}
            {canBuzz ? (
              <button
                type="button"
                onClick={() => send({ type: 'game:buzz' })}
                className="w-28 h-28 rounded-full buzz-active flex flex-col items-center justify-center text-white font-extrabold cursor-pointer select-none"
              >
                <Zap className="w-8 h-8 fill-white mb-0.5" />
                <span className="tracking-wider text-base">BUZZ</span>
              </button>
            ) : (
              <div className="rounded-xl bg-[#071126]/65 border border-slate-600/50 px-5 py-3 text-sm text-slate-200 text-center">
                Andere Spieler können die Frage jetzt über den roten Buzzer abstauben.
              </div>
            )}
          </div>
        )}

        {aq.stage === 'resolved' && (
          <div className="max-w-xl mx-auto">
            <div
              className={`rounded-xl px-5 py-4 text-center border space-y-1 ${
                aq.lastWasCorrect
                  ? 'bg-emerald-950/75 border-emerald-400/60 text-emerald-100'
                  : 'bg-[#071126]/85 border-sky-400/40 text-sky-100'
              }`}
            >
              <div className="flex items-center justify-center gap-2 font-bold text-lg">
                {aq.lastWasCorrect ? (
                  <CheckCircle2 className="w-5 h-5 text-emerald-300" />
                ) : null}
                <span>{aq.statusMessage}</span>
              </div>
              {aq.revealedAnswer && (
                <p className="text-base">
                  Lösung: <span className="font-extrabold text-white">{aq.revealedAnswer}</span>
                </p>
              )}
            </div>
          </div>
        )}

        {/* Host moderation skip control */}
        {isHost && aq.stage !== 'resolved' && (
          <div className="mt-6 flex justify-end">
            <button
              type="button"
              onClick={() => send({ type: 'game:skip_question' })}
              className="text-xs text-sky-200/75 hover:text-white underline cursor-pointer"
            >
              Frage auflösen & überspringen (Host)
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
