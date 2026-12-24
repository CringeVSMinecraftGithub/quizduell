import { useCallback, useEffect, useState } from 'react';
import { ArrowRight, Globe2, RefreshCw, Trash2, Users, X } from 'lucide-react';
import type { PublicRoomSummary, UserRole } from '../types';
import { apiFetch } from '../lib/api';
import { canManageRooms } from '../lib/roles';
import { PlayerAvatar, RoleBadgeIcon } from '../lib/avatars';
import { ConfirmModal } from './ConfirmModal';

interface PublicRoomsModalProps {
  userRole?: UserRole;
  onClose: () => void;
  onJoinRoom: (code: string) => void;
  onRoomDeleted?: (code: string) => void;
}

const PHASE_META: Record<PublicRoomSummary['phase'], { label: string; cls: string }> = {
  lobby: { label: 'Lobby', cls: 'bg-emerald-950/80 border-emerald-400/60 text-emerald-200' },
  playing: { label: 'Läuft', cls: 'bg-amber-950/80 border-amber-400/60 text-amber-200' },
  gameover: { label: 'Beendet', cls: 'bg-slate-900 border-slate-600 text-slate-300' },
};

export function PublicRoomsModal({ userRole, onClose, onJoinRoom, onRoomDeleted }: PublicRoomsModalProps) {
  const canDelete = userRole ? canManageRooms(userRole) : false;
  const [rooms, setRooms] = useState<PublicRoomSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [deletingCode, setDeletingCode] = useState<string | null>(null);
  const [confirmRoom, setConfirmRoom] = useState<PublicRoomSummary | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadRooms = useCallback(async (isManual = false) => {
    if (isManual) setRefreshing(true);
    const res = await apiFetch<{ rooms: PublicRoomSummary[] }>('/api/rooms/public');
    if (res.ok) {
      setRooms(res.data.rooms);
      setError(null);
    } else {
      setError(res.error);
    }
    setLoading(false);
    setRefreshing(false);
  }, []);

  const handleConfirmDelete = useCallback(async () => {
    if (!confirmRoom) return;
    const targetCode = confirmRoom.code;
    setConfirmRoom(null);
    setDeletingCode(targetCode);
    setError(null);
    const res = await apiFetch<{ ok: boolean; code: string; deleted: boolean }>(
      `/api/admin/rooms/${targetCode}`,
      { method: 'DELETE' }
    );
    setDeletingCode(null);
    if (!res.ok) {
      setError(res.error);
      return;
    }
    setRooms((prev) => prev.filter((r) => r.code !== targetCode));
    onRoomDeleted?.(targetCode);
  }, [confirmRoom, onRoomDeleted]);

  useEffect(() => {
    void loadRooms(false);
    const id = setInterval(() => {
      if (document.visibilityState === 'visible') {
        void loadRooms(false);
      }
    }, 4000);
    return () => clearInterval(id);
  }, [loadRooms]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !confirmRoom) onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose, confirmRoom]);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-[#030712]/80 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl max-h-[86dvh] flex flex-col rounded-2xl bg-[#0b162c] border border-sky-400/45 shadow-2xl overflow-hidden anim-modal-pop"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-5 py-4 border-b border-slate-800 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <Globe2 className="w-5 h-5 text-sky-400 shrink-0" />
            <h2 className="text-lg sm:text-xl font-extrabold text-white truncate">
              Öffentliche Räume
            </h2>
            {!loading && (
              <span className="text-xs font-mono text-slate-400 tabular-nums shrink-0">
                ({rooms.length})
              </span>
            )}
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => void loadRooms(true)}
              disabled={refreshing}
              className="p-2 rounded-lg bg-[#060c1a] border border-slate-700 hover:border-sky-400 text-slate-300 hover:text-white transition-colors cursor-pointer disabled:opacity-50"
              title="Aktualisieren"
              aria-label="Räume aktualisieren"
            >
              <RefreshCw className={`w-4 h-4 ${refreshing ? 'animate-spin' : ''}`} />
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-2 rounded-lg bg-[#060c1a] border border-slate-700 hover:border-slate-500 text-slate-300 hover:text-white transition-colors cursor-pointer"
              aria-label="Schließen"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-3">
          {error && (
            <div className="rounded-xl bg-rose-950/75 border border-rose-500/50 px-4 py-3 text-sm text-rose-200 text-center">
              {error}
            </div>
          )}

          {loading ? (
            <div className="py-12 text-center text-sm text-slate-400">
              Suche nach öffentlichen Räumen…
            </div>
          ) : rooms.length === 0 ? (
            <div className="py-12 px-4 text-center space-y-2">
              <Globe2 className="w-10 h-10 mx-auto text-slate-600" />
              <p className="text-base font-bold text-slate-200">
                Aktuell gibt es keine öffentlichen Räume.
              </p>
              <p className="text-xs sm:text-sm text-slate-400">
                Erstelle einfach einen eigenen Raum – andere Spieler sehen ihn hier sofort.
              </p>
            </div>
          ) : (
            <div className="space-y-2.5">
              {rooms.map((r) => {
                const phaseMeta = PHASE_META[r.phase];
                const isFull = r.memberCount >= r.maxMembers;
                const isDeleting = deletingCode === r.code;
                return (
                  <div
                    key={r.code}
                    className="rounded-xl bg-[#060c1a]/95 border border-slate-700/80 hover:border-sky-400/50 px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 transition-colors"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <PlayerAvatar src={r.hostAvatarUrl} name={r.hostName} size="sm" />
                      <div className="min-w-0 space-y-1">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="font-bold text-white text-sm sm:text-base truncate max-w-[180px]">
                            {r.hostName}
                          </span>
                          <RoleBadgeIcon role={r.hostRole} size="xs" />
                          <span className="font-mono text-xs text-sky-300 tracking-widest bg-sky-950/70 border border-sky-500/35 px-1.5 py-0.5 rounded">
                            {r.code}
                          </span>
                        </div>
                        <div className="flex items-center gap-2 flex-wrap text-xs">
                          <span className={`px-2 py-0.5 rounded border font-semibold ${phaseMeta.cls}`}>
                            {phaseMeta.label}
                          </span>
                          <span className="px-2 py-0.5 rounded bg-slate-900 border border-slate-700 text-slate-300 font-medium">
                            {r.mode === 'team' ? 'Team' : 'FFA'}
                          </span>
                          <span className="inline-flex items-center gap-1 text-slate-300 font-mono tabular-nums">
                            <Users className="w-3.5 h-3.5 text-slate-400" />
                            {r.memberCount}/{r.maxMembers}
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      {canDelete && (
                        <button
                          type="button"
                          disabled={isDeleting}
                          onClick={() => setConfirmRoom(r)}
                          className="inline-flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-xl text-sm font-bold min-h-[42px] bg-rose-950/80 border border-rose-500/60 hover:bg-rose-900/80 hover:border-rose-400 text-rose-200 transition-colors cursor-pointer disabled:opacity-50"
                          title="Raum beenden und löschen"
                          aria-label={`Raum ${r.code} beenden und löschen`}
                        >
                          <Trash2 className="w-4 h-4" />
                          <span className="sm:hidden lg:inline">
                            {isDeleting ? 'Lösche…' : 'Beenden'}
                          </span>
                        </button>
                      )}
                      <button
                        type="button"
                        disabled={!r.canJoin || isDeleting}
                        onClick={() => {
                          onClose();
                          onJoinRoom(r.code);
                        }}
                        className={`flex-1 sm:flex-none shrink-0 inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl text-sm font-bold min-h-[42px] transition-all ${
                          r.canJoin && !isDeleting
                            ? 'point-tile text-white cursor-pointer hover:brightness-110'
                            : 'bg-slate-800 border border-slate-700 text-slate-400 cursor-not-allowed'
                        }`}
                      >
                        <span>
                          {r.canJoin ? 'Beitreten' : isFull ? 'Voll' : r.phase === 'playing' ? 'Läuft' : 'Beendet'}
                        </span>
                        {r.canJoin && <ArrowRight className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {confirmRoom && (
        <ConfirmModal
          title={`Raum ${confirmRoom.code} beenden?`}
          description={`Der Raum von ${confirmRoom.hostName} (${confirmRoom.memberCount} Spieler) wird sofort beendet, dauerhaft gelöscht und aus den öffentlichen Räumen entfernt.`}
          confirmLabel="Beenden & löschen"
          onConfirm={() => void handleConfirmDelete()}
          onCancel={() => setConfirmRoom(null)}
        />
      )}
    </div>
  );
}
