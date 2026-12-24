import { useCallback, useEffect, useRef, useState } from 'react';
import { AlertTriangle } from 'lucide-react';
import type { PublicUser, RoomSnapshot, UserWarning } from './types';
import { apiFetch } from './lib/api';
import { playSound } from './lib/sound';
import { AuthView } from './components/AuthView';
import { StartScreen } from './components/StartScreen';
import { LobbyView } from './components/LobbyView';
import { GameBoardView } from './components/GameBoardView';
import { GameOverView } from './components/GameOverView';
import { SettingsModal } from './components/SettingsModal';
import { LeaderboardModal } from './components/LeaderboardModal';

interface ToastState {
  message: string;
  tone: 'error' | 'success' | 'info';
}

function isAccountBanError(status: number, message: string, bannedFlag?: boolean): boolean {
  if (bannedFlag === true) return true;
  if (status !== 403) return false;
  if (message.includes('Raum')) return false;
  return /dein account wurde .*gesperrt|account ist .*gesperrt|permanent gesperrt|dauerhaft gesperrt|temporär gesperrt/i.test(message);
}

function warningsSignature(warnings: UserWarning[] | undefined): string {
  if (!warnings || warnings.length === 0) return '';
  return warnings.map((w) => `${w.id}:${w.acknowledged ? 1 : 0}`).join('|');
}

export default function App() {
  const [authChecked, setAuthChecked] = useState(false);
  const [hasAdmin, setHasAdmin] = useState(false);
  const [user, setUser] = useState<PublicUser | null>(null);
  const [activeRoomCode, setActiveRoomCode] = useState<string | null>(null);
  const [openReportCount, setOpenReportCount] = useState(0);
  const [banNotice, setBanNotice] = useState<string | null>(null);
  const [room, setRoom] = useState<RoomSnapshot | null>(null);
  const [toast, setToast] = useState<ToastState | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [leaderboardOpen, setLeaderboardOpen] = useState(false);
  const [ackLoading, setAckLoading] = useState(false);

  const prevStageRef = useRef<string | null>(null);
  const prevPhaseRef = useRef<string | null>(null);
  const currentRoomCodeRef = useRef<string | null>(null);
  const lastAppliedVersionRef = useRef<number>(-1);
  const phaseRef = useRef<string | null>(null);
  const hasActiveQuestionRef = useRef<boolean>(false);
  const pollInFlightRef = useRef(false);
  const ackedWarningIdsRef = useRef<Set<string>>(new Set());
  const pendingJoinCodeRef = useRef<string | null>(null);

  // Capture ?join=123456 invite link from URL on initial mount
  useEffect(() => {
    try {
      const url = new URL(window.location.href);
      const join = url.searchParams.get('join');
      if (join && /^\d{6}$/.test(join)) {
        pendingJoinCodeRef.current = join;
        url.searchParams.delete('join');
        window.history.replaceState({}, '', `${url.pathname}${url.search}${url.hash}`);
      }
    } catch {
      // Ignore URL parse errors
    }
  }, []);

  const showToast = useCallback((message: string, tone: ToastState['tone'] = 'error') => {
    setToast({ message, tone });
    setTimeout(() => {
      setToast((curr) => (curr && curr.message === message ? null : curr));
    }, 3500);
  }, []);

  const syncWarnings = useCallback((incoming?: UserWarning[]) => {
    if (!incoming) return;
    const merged = incoming.map((w) =>
      ackedWarningIdsRef.current.has(w.id) ? { ...w, acknowledged: true } : w
    );
    const nextSig = warningsSignature(merged);
    setUser((curr) => {
      if (!curr) return curr;
      if (warningsSignature(curr.warnings) === nextSig) return curr;
      return { ...curr, warnings: merged };
    });
  }, []);

  const forceLogoutBanned = useCallback((reason: string) => {
    currentRoomCodeRef.current = null;
    lastAppliedVersionRef.current = -1;
    phaseRef.current = null;
    hasActiveQuestionRef.current = false;
    pollInFlightRef.current = false;
    setRoom(null);
    setActiveRoomCode(null);
    setUser(null);
    setOpenReportCount(0);
    setSettingsOpen(false);
    setLeaderboardOpen(false);
    setBanNotice(reason);
  }, []);

  const applyRoomSnapshot = useCallback((snap: RoomSnapshot) => {
    const incomingVer = typeof snap.version === 'number' ? snap.version : 0;
    if (
      currentRoomCodeRef.current === snap.code &&
      incomingVer > 0 &&
      lastAppliedVersionRef.current > incomingVer
    ) {
      // Ignore stale out-of-order response from an older poll
      return;
    }
    if (currentRoomCodeRef.current !== snap.code) {
      lastAppliedVersionRef.current = incomingVer;
    } else if (incomingVer >= lastAppliedVersionRef.current) {
      lastAppliedVersionRef.current = incomingVer;
    }

    setRoom(snap);
    setActiveRoomCode(snap.code);
    currentRoomCodeRef.current = snap.code;
    phaseRef.current = snap.phase;
    hasActiveQuestionRef.current = Boolean(snap.activeQuestion);

    // Play sound cues on state transitions
    const stage = snap.activeQuestion?.stage ?? null;
    if (stage !== prevStageRef.current) {
      if (stage === 'answering' && !snap.activeQuestion?.isSteal) playSound('pick');
      else if (stage === 'answering' && snap.activeQuestion?.isSteal) playSound('buzz');
      else if (stage === 'wrong_review' || stage === 'challenge_result') playSound('wrong');
      else if (stage === 'challenge') playSound('challenge');
      else if (stage === 'buzz_open') playSound('buzz');
      else if (stage === 'resolved' && snap.activeQuestion?.lastWasCorrect) {
        playSound('correct');
      }
      prevStageRef.current = stage;
    }
    if (snap.phase !== prevPhaseRef.current) {
      if (snap.phase === 'gameover') playSound('win');
      prevPhaseRef.current = snap.phase;
    }
  }, []);

  // Auto-restore browser session on boot
  useEffect(() => {
    let active = true;
    void apiFetch<{
      user: PublicUser | null;
      activeRoomCode: string | null;
      hasAdmin: boolean;
      openReportCount?: number;
      banNotice?: string;
    }>('/api/auth/me').then((res) => {
      if (!active) return;
      if (res.ok) {
        setHasAdmin(Boolean(res.data.hasAdmin));
        setOpenReportCount(res.data.openReportCount ?? 0);
        if (res.data.banNotice) {
          setBanNotice(res.data.banNotice);
        }
        if (res.data.user) {
          ackedWarningIdsRef.current.clear();
          setUser(res.data.user);
          setActiveRoomCode(res.data.activeRoomCode);
        }
      } else {
        showToast(res.error);
      }
      setAuthChecked(true);
    });
    return () => {
      active = false;
    };
  }, [showToast]);

  // Lightweight live check on StartScreen (detects instant bans, warnings, role changes & report counts)
  useEffect(() => {
    if (!authChecked || !user || room?.code) return;

    let cancelled = false;
    let inFlight = false;
    let timerId: ReturnType<typeof setTimeout> | null = null;

    const checkSession = async () => {
      if (cancelled || currentRoomCodeRef.current) return;
      if (document.visibilityState === 'visible' && !inFlight) {
        inFlight = true;
        const res = await apiFetch<{
          user: PublicUser | null;
          activeRoomCode: string | null;
          hasAdmin: boolean;
          openReportCount?: number;
          banNotice?: string;
        }>('/api/auth/me');
        inFlight = false;

        if (cancelled || currentRoomCodeRef.current) return;

        if (res.ok) {
          setHasAdmin(Boolean(res.data.hasAdmin));
          if (res.data.banNotice) {
            forceLogoutBanned(res.data.banNotice);
            return;
          }
          if (!res.data.user) {
            setUser(null);
            setActiveRoomCode(null);
            setOpenReportCount(0);
            setSettingsOpen(false);
            return;
          }
          setOpenReportCount(res.data.openReportCount ?? 0);
          setActiveRoomCode(res.data.activeRoomCode);
          const fresh = res.data.user;
          const mergedWarnings = fresh.warnings.map((w) =>
            ackedWarningIdsRef.current.has(w.id) ? { ...w, acknowledged: true } : w
          );
          setUser((curr) => {
            if (!curr) return { ...fresh, warnings: mergedWarnings };
            if (
              curr.name === fresh.name &&
              curr.role === fresh.role &&
              curr.avatarUrl === fresh.avatarUrl &&
              warningsSignature(curr.warnings) === warningsSignature(mergedWarnings)
            ) {
              return curr;
            }
            return { ...fresh, warnings: mergedWarnings };
          });
        } else if (isAccountBanError(res.status, res.error, res.banned)) {
          forceLogoutBanned(res.error);
          return;
        }
      }

      if (!cancelled) {
        timerId = setTimeout(() => void checkSession(), 2000);
      }
    };

    timerId = setTimeout(() => void checkSession(), 2000);

    const onWake = () => {
      if (document.visibilityState === 'visible' && timerId) {
        clearTimeout(timerId);
        void checkSession();
      }
    };
    document.addEventListener('visibilitychange', onWake);
    window.addEventListener('focus', onWake);

    return () => {
      cancelled = true;
      if (timerId) clearTimeout(timerId);
      document.removeEventListener('visibilitychange', onWake);
      window.removeEventListener('focus', onWake);
    };
  }, [authChecked, user?.id, room?.code, forceLogoutBanned]);

  // Adaptive versioned delta-polling while inside a room (fast, minimal bandwidth, zero WebSockets)
  useEffect(() => {
    if (!user || !room?.code) return;

    const code = room.code;
    let cancelled = false;
    let timerId: ReturnType<typeof setTimeout> | null = null;
    let consecutiveErrors = 0;

    const computeDelay = () => {
      const phase = phaseRef.current;
      if (phase === 'playing') return hasActiveQuestionRef.current ? 450 : 750;
      if (phase === 'lobby') return 950;
      return 2500;
    };

    const pollOnce = async () => {
      if (cancelled || currentRoomCodeRef.current !== code) return;

      if (document.visibilityState === 'visible' && !pollInFlightRef.current) {
        pollInFlightRef.current = true;
        const sinceParam =
          lastAppliedVersionRef.current > 0
            ? `?sinceVersion=${lastAppliedVersionRef.current}`
            : '';
        const res = await apiFetch<{
          room?: RoomSnapshot;
          unchanged?: boolean;
          version?: number;
          serverTimeMs?: number;
          warnings?: UserWarning[];
        }>(`/api/rooms/${code}/state${sinceParam}`);
        pollInFlightRef.current = false;

        if (cancelled || currentRoomCodeRef.current !== code) return;

        if (res.ok) {
          consecutiveErrors = 0;
          syncWarnings(res.data.warnings);
          if (res.data.room) {
            applyRoomSnapshot(res.data.room);
          } else if (res.data.unchanged && typeof res.data.version === 'number') {
            if (res.data.version > lastAppliedVersionRef.current) {
              lastAppliedVersionRef.current = res.data.version;
            }
          }
        } else {
          if (isAccountBanError(res.status, res.error, res.banned)) {
            forceLogoutBanned(res.error);
            return;
          }
          if (res.status === 404 || res.status === 403) {
            currentRoomCodeRef.current = null;
            lastAppliedVersionRef.current = -1;
            phaseRef.current = null;
            hasActiveQuestionRef.current = false;
            setRoom(null);
            setActiveRoomCode(null);
            showToast(res.error);
            return;
          }
          consecutiveErrors = Math.min(4, consecutiveErrors + 1);
        }
      }

      const baseDelay = computeDelay();
      const delay = consecutiveErrors > 0 ? Math.min(4000, baseDelay * (consecutiveErrors + 1)) : baseDelay;
      timerId = setTimeout(() => void pollOnce(), delay);
    };

    timerId = setTimeout(() => void pollOnce(), computeDelay());

    const onVisibility = () => {
      if (document.visibilityState === 'visible' && timerId) {
        clearTimeout(timerId);
        void pollOnce();
      }
    };
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('focus', onVisibility);

    return () => {
      cancelled = true;
      if (timerId) clearTimeout(timerId);
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('focus', onVisibility);
    };
  }, [user?.id, room?.code, applyRoomSnapshot, showToast, forceLogoutBanned, syncWarnings]);

  const sendAction = useCallback(
    async (payload: Record<string, unknown>) => {
      const code = currentRoomCodeRef.current;
      if (!code) return;

      const res = await apiFetch<{
        room?: RoomSnapshot;
        left?: boolean;
        warnings?: UserWarning[];
      }>(`/api/rooms/${code}/action`, {
        method: 'POST',
        body: JSON.stringify(payload),
      });

      if (!res.ok) {
        if (isAccountBanError(res.status, res.error, res.banned)) {
          forceLogoutBanned(res.error);
          return;
        }
        showToast(res.error);
        return;
      }

      if (res.data.left) {
        currentRoomCodeRef.current = null;
        lastAppliedVersionRef.current = -1;
        phaseRef.current = null;
        hasActiveQuestionRef.current = false;
        setRoom(null);
        setActiveRoomCode(null);
        return;
      }

      if (res.data.warnings) {
        syncWarnings(res.data.warnings);
      }

      if (res.data.room) {
        applyRoomSnapshot(res.data.room);
      }
    },
    [applyRoomSnapshot, showToast, forceLogoutBanned, syncWarnings]
  );

  const handleEnterRoom = useCallback(
    async (code: string) => {
      const res = await apiFetch<{ room: RoomSnapshot; warnings?: UserWarning[] }>(
        `/api/rooms/${code}/join`,
        { method: 'POST' }
      );
      if (!res.ok) {
        if (isAccountBanError(res.status, res.error, res.banned)) {
          forceLogoutBanned(res.error);
          return;
        }
        showToast(res.error);
        return;
      }
      if (res.data.warnings) {
        syncWarnings(res.data.warnings);
      }
      applyRoomSnapshot(res.data.room);
    },
    [applyRoomSnapshot, showToast, forceLogoutBanned, syncWarnings]
  );

  // Auto-join invited room once user is authenticated and not already inside a room
  useEffect(() => {
    if (!authChecked || !user || room?.code || !pendingJoinCodeRef.current) return;
    const code = pendingJoinCodeRef.current;
    pendingJoinCodeRef.current = null;
    void handleEnterRoom(code);
  }, [authChecked, user, room?.code, handleEnterRoom]);

  const handleLeaveRoom = useCallback(async () => {
    const code = currentRoomCodeRef.current;
    currentRoomCodeRef.current = null;
    lastAppliedVersionRef.current = -1;
    phaseRef.current = null;
    hasActiveQuestionRef.current = false;
    setRoom(null);
    setActiveRoomCode(null);
    if (code) {
      await apiFetch(`/api/rooms/${code}/action`, {
        method: 'POST',
        body: JSON.stringify({ type: 'room:leave' }),
      });
    }
  }, []);

  const handleLogout = useCallback(async () => {
    currentRoomCodeRef.current = null;
    lastAppliedVersionRef.current = -1;
    phaseRef.current = null;
    hasActiveQuestionRef.current = false;
    ackedWarningIdsRef.current.clear();
    await apiFetch('/api/auth/logout', { method: 'POST' });
    setUser(null);
    setRoom(null);
    setActiveRoomCode(null);
    setOpenReportCount(0);
    setBanNotice(null);
    setSettingsOpen(false);
    setLeaderboardOpen(false);
  }, []);

  const handleAckWarnings = useCallback(async () => {
    const currentUnacked = user?.warnings?.filter((w) => !w.acknowledged) ?? [];
    currentUnacked.forEach((w) => ackedWarningIdsRef.current.add(w.id));
    setAckLoading(true);
    const res = await apiFetch<{ user: PublicUser }>('/api/account/warnings/ack', {
      method: 'POST',
    });
    setAckLoading(false);
    if (res.ok) {
      setUser(res.data.user);
    } else if (isAccountBanError(res.status, res.error, res.banned)) {
      forceLogoutBanned(res.error);
    } else {
      currentUnacked.forEach((w) => ackedWarningIdsRef.current.delete(w.id));
      showToast(res.error);
    }
  }, [user?.warnings, showToast, forceLogoutBanned]);

  const handleSendProp = useCallback(
    (msg: Record<string, unknown>) => {
      void sendAction(msg);
    },
    [sendAction]
  );

  const unacknowledgedWarnings = user?.warnings?.filter((w) => !w.acknowledged) ?? [];

  if (!authChecked) {
    return (
      <div className="min-h-screen studio-bg flex items-center justify-center text-slate-300 text-sm">
        Lade Quizduell…
      </div>
    );
  }

  return (
    <>
      {!user ? (
        <AuthView
          hasAdmin={hasAdmin}
          banNotice={banNotice}
          onAuthenticated={(u, roomCode, reportsCount = 0) => {
            ackedWarningIdsRef.current.clear();
            setBanNotice(null);
            setUser(u);
            setActiveRoomCode(roomCode);
            setOpenReportCount(reportsCount);
            if (u.isAdmin) setHasAdmin(true);
          }}
        />
      ) : !room ? (
        <StartScreen
          user={user}
          activeRoomCode={activeRoomCode}
          openReportCount={openReportCount}
          onEnterRoom={(code) => void handleEnterRoom(code)}
          onOpenSettings={() => setSettingsOpen(true)}
          onOpenLeaderboard={() => setLeaderboardOpen(true)}
          onLogout={() => void handleLogout()}
          onRoomDeleted={(deletedCode) => {
            setActiveRoomCode((prev) => (prev === deletedCode ? null : prev));
            showToast(`Raum ${deletedCode} wurde beendet und gelöscht.`);
          }}
        />
      ) : room.phase === 'lobby' ? (
        <LobbyView
          user={user}
          room={room}
          send={handleSendProp}
          onLeave={() => void handleLeaveRoom()}
          onToast={showToast}
        />
      ) : room.phase === 'playing' ? (
        <GameBoardView
          user={user}
          room={room}
          send={handleSendProp}
          onLeave={() => void handleLeaveRoom()}
          onToast={showToast}
        />
      ) : (
        <GameOverView
          user={user}
          room={room}
          send={handleSendProp}
          onOpenLeaderboard={() => setLeaderboardOpen(true)}
          onLeave={() => void handleLeaveRoom()}
        />
      )}

      {user && settingsOpen && (
        <SettingsModal
          user={user}
          openReportCount={openReportCount}
          onOpenReportCountChange={setOpenReportCount}
          onClose={() => setSettingsOpen(false)}
          onUserUpdated={(updated) => setUser(updated)}
        />
      )}

      {user && leaderboardOpen && (
        <LeaderboardModal user={user} onClose={() => setLeaderboardOpen(false)} />
      )}

      {user && unacknowledgedWarnings.length > 0 && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-2xl bg-[#0b162c] border-2 border-amber-400/80 shadow-2xl p-6 space-y-4 anim-modal-pop">
            <div className="flex items-center gap-3 text-amber-300">
              <AlertTriangle className="w-7 h-7 shrink-0" />
              <h2 className="text-xl font-extrabold text-white">
                {unacknowledgedWarnings.length > 1 ? 'Verwarnungen erhalten' : 'Verwarnung erhalten'}
              </h2>
            </div>
            <div className="space-y-2.5 max-h-60 overflow-y-auto">
              {unacknowledgedWarnings.map((w) => (
                <div
                  key={w.id}
                  className="rounded-xl bg-amber-950/45 border border-amber-500/40 px-4 py-3 text-sm space-y-1"
                >
                  <p className="font-semibold text-amber-100 whitespace-pre-wrap break-words">
                    {w.reason}
                  </p>
                  <p className="text-xs text-amber-200/70">Von {w.issuedBy}</p>
                </div>
              ))}
            </div>
            <button
              type="button"
              disabled={ackLoading}
              onClick={() => void handleAckWarnings()}
              className="w-full py-3 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-extrabold text-sm cursor-pointer disabled:opacity-60 min-h-[44px]"
            >
              {ackLoading ? 'Wird bestätigt…' : 'Verstanden'}
            </button>
          </div>
        </div>
      )}

      {toast && (
        <div
          className={`fixed bottom-4 inset-x-4 sm:inset-x-auto sm:left-1/2 sm:-translate-x-1/2 z-50 rounded-xl px-5 py-2.5 text-sm font-medium shadow-2xl text-center anim-toast-in border ${
            toast.tone === 'success'
              ? 'bg-emerald-950/95 border-emerald-400/70 text-emerald-100'
              : toast.tone === 'info'
                ? 'bg-sky-950/95 border-sky-400/70 text-sky-100'
                : 'bg-rose-950/95 border-rose-400/70 text-rose-100'
          }`}
        >
          {toast.message}
        </div>
      )}
    </>
  );
}
