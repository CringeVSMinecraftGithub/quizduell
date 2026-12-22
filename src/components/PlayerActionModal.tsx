import { useEffect, useState, type FormEvent } from 'react';
import { Ban, Flag, UserX, X } from 'lucide-react';
import { REPORT_REASONS, type ReportReason, type RoomMember } from '../types';
import { apiFetch } from '../lib/api';
import { FOUNDER_USERNAME_LOWER } from '../lib/roles';
import { PlayerAvatar, RoleBadgeIcon, RolePill } from '../lib/avatars';

interface PlayerActionModalProps {
  member: RoomMember;
  roomCode: string;
  isHost: boolean;
  isLobby: boolean;
  onClose: () => void;
  onKick?: (userId: string) => void;
  onBan?: (userId: string) => void;
  onReported?: (message: string) => void;
}

export function PlayerActionModal({
  member,
  roomCode,
  isHost,
  isLobby,
  onClose,
  onKick,
  onBan,
  onReported,
}: PlayerActionModalProps) {
  const [view, setView] = useState<'menu' | 'report'>('menu');
  const [reason, setReason] = useState<ReportReason>('Beleidigen');
  const [details, setDetails] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const isFounder = member.username.toLowerCase() === FOUNDER_USERNAME_LOWER || member.role === 'founder';

  async function handleSubmitReport(e: FormEvent) {
    e.preventDefault();
    setError(null);
    if (reason === 'Sonstiges' && details.trim().length < 3) {
      setError('Bitte beschreibe den Grund kurz im Textfeld.');
      return;
    }
    setSubmitting(true);
    const res = await apiFetch('/api/reports', {
      method: 'POST',
      body: JSON.stringify({
        reportedUserId: member.userId,
        reason,
        details: details.trim(),
        roomCode,
      }),
    });
    setSubmitting(false);
    if (!res.ok) {
      setError(res.error);
      return;
    }
    onReported?.(`Meldung über ${member.name} wurde gesendet.`);
    onClose();
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md rounded-2xl bg-[#0b162c] border border-sky-500/45 shadow-2xl p-5 sm:p-6 space-y-5 anim-modal-pop"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <PlayerAvatar src={member.avatarUrl} name={member.name} size="md" />
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <span className="font-bold text-white text-lg truncate">{member.name}</span>
                <RoleBadgeIcon role={member.role} size="sm" />
              </div>
              <div className="flex flex-wrap items-center gap-2 mt-0.5">
                <span className="text-xs text-slate-400 font-mono truncate">@{member.username}</span>
                <RolePill role={member.role} />
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Schließen"
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {view === 'menu' ? (
          <div className="space-y-2.5">
            {isHost && isLobby && (
              <>
                <button
                  type="button"
                  onClick={() => {
                    onKick?.(member.userId);
                    onClose();
                  }}
                  className="w-full flex items-center justify-center gap-2 py-3 px-4 rounded-xl bg-amber-950/75 hover:bg-amber-900/80 border border-amber-400/60 text-amber-100 font-bold text-sm cursor-pointer transition-colors min-h-[46px]"
                >
                  <UserX className="w-4 h-4 shrink-0" />
                  Aus Raum werfen
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onBan?.(member.userId);
                    onClose();
                  }}
                  className="w-full flex items-center justify-center gap-2 py-3 px-4 rounded-xl bg-rose-950/85 hover:bg-rose-900/90 border border-rose-400/70 text-rose-100 font-bold text-sm cursor-pointer transition-colors min-h-[46px]"
                >
                  <Ban className="w-4 h-4 shrink-0" />
                  Aus Raum sperren
                </button>
              </>
            )}

            {!isFounder ? (
              <button
                type="button"
                onClick={() => setView('report')}
                className="w-full flex items-center justify-center gap-2 py-3 px-4 rounded-xl bg-[#071126] hover:bg-[#102348] border border-rose-500/45 text-rose-200 font-bold text-sm cursor-pointer transition-colors min-h-[46px]"
              >
                <Flag className="w-4 h-4 shrink-0" />
                Spieler melden
              </button>
            ) : (
              <p className="text-xs text-slate-400 text-center py-2">
                Der Founder kann nicht gemeldet werden.
              </p>
            )}
          </div>
        ) : (
          <form onSubmit={handleSubmitReport} className="space-y-4">
            <div>
              <p className="text-sm font-semibold text-slate-200 mb-2">Grund auswählen</p>
              <div className="grid grid-cols-2 gap-2">
                {REPORT_REASONS.map((r) => (
                  <button
                    key={r}
                    type="button"
                    onClick={() => {
                      setReason(r);
                      setError(null);
                    }}
                    className={`py-2.5 px-3 rounded-xl text-sm font-semibold border cursor-pointer transition-colors min-h-[44px] ${
                      reason === r
                        ? 'bg-[#b31234] border-[#ff4267] text-white'
                        : 'bg-[#060c1a] border-slate-700 text-slate-300 hover:text-white'
                    }`}
                  >
                    {r}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-200 mb-1.5">
                {reason === 'Sonstiges'
                  ? 'Grund beschreiben (Pflichtfeld)'
                  : 'Zusätzliche Details (optional)'}
              </label>
              <textarea
                rows={3}
                maxLength={400}
                required={reason === 'Sonstiges'}
                value={details}
                onChange={(e) => setDetails(e.target.value)}
                placeholder={
                  reason === 'Sonstiges'
                    ? 'Bitte beschreibe, was passiert ist…'
                    : 'Optionale Hinweise für Moderatoren/Admins…'
                }
                className="w-full rounded-xl bg-[#060c1a] border border-slate-700 focus:border-sky-400 focus:outline-none px-3.5 py-2.5 text-sm text-white placeholder-slate-500 resize-none"
              />
            </div>

            {error && (
              <div className="rounded-xl bg-rose-950/75 border border-rose-500/50 px-3.5 py-2 text-xs text-rose-200">
                {error}
              </div>
            )}

            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={() => setView('menu')}
                className="px-4 py-2.5 rounded-xl bg-[#060c1a] border border-slate-700 text-slate-300 hover:text-white text-sm font-semibold cursor-pointer min-h-[44px]"
              >
                Zurück
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="flex-1 py-2.5 px-4 rounded-xl cat-tile text-white font-bold text-sm cursor-pointer disabled:opacity-60 min-h-[44px]"
              >
                {submitting ? 'Wird gesendet…' : 'Meldung absenden'}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
