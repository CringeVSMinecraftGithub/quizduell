import { useCallback, useEffect, useRef, useState } from 'react';
import type { PublicUser, RoomSnapshot } from './types';
import { apiFetch } from './lib/api';
import { playSound } from './lib/sound';
import { AuthView } from './components/AuthView';
import { StartScreen } from './components/StartScreen';
import { LobbyView } from './components/LobbyView';
import { GameBoardView } from './components/GameBoardView';
import { GameOverView } from './components/GameOverView';
import { SettingsModal } from './components/SettingsModal';

export default function App() {
  const [authChecked, setAuthChecked] = useState(false);
  const [hasAdmin, setHasAdmin] = useState(false);
  const [user, setUser] = useState<PublicUser | null>(null);
  const [activeRoomCode, setActiveRoomCode] = useState<string | null>(null);
  const [room, setRoom] = useState<RoomSnapshot | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);

  const prevStageRef = useRef<string | null>(null);
  const prevPhaseRef = useRef<string | null>(null);
  const currentRoomCodeRef = useRef<string | null>(null);
  const phaseRef = useRef<string | null>(null);
  const pollInFlightRef = useRef(false);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    setTimeout(() => {
      setToast((curr) => (curr === msg ? null : curr));
    }, 3500);
  }, []);

  const applyRoomSnapshot = useCallback((snap: RoomSnapshot) => {
    setRoom(snap);
    setActiveRoomCode(snap.code);
    currentRoomCodeRef.current = snap.code;
    phaseRef.current = snap.phase;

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
    void apiFetch<{ user: PublicUser | null; activeRoomCode: string | null; hasAdmin: boolean }>(
      '/api/auth/me'
    ).then((res) => {
      if (!active) return;
      if (res.ok) {
        setHasAdmin(Boolean(res.data.hasAdmin));
        if (res.data.user) {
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

  // Adaptive fast polling while inside a room (replaces WebSockets for Vercel Serverless)
  useEffect(() => {
    if (!user || !room?.code) return;

    const code = room.code;
    let cancelled = false;
    let timerId: ReturnType<typeof setTimeout> | null = null;

    const pollOnce = async () => {
      if (cancelled || currentRoomCodeRef.current !== code) return;

      if (document.visibilityState === 'visible' && !pollInFlightRef.current) {
        pollInFlightRef.current = true;
        const res = await apiFetch<{ room: RoomSnapshot }>(`/api/rooms/${code}/state`);
        pollInFlightRef.current = false;

        if (cancelled || currentRoomCodeRef.current !== code) return;

        if (res.ok && res.data.room) {
          applyRoomSnapshot(res.data.room);
        } else if (!res.ok && (res.status === 404 || res.status === 403)) {
          currentRoomCodeRef.current = null;
          phaseRef.current = null;
          setRoom(null);
          setActiveRoomCode(null);
          showToast(res.error);
          return;
        }
      }

      const phase = phaseRef.current;
      const delay = phase === 'playing' ? 700 : phase === 'lobby' ? 1400 : 3000;
      timerId = setTimeout(() => void pollOnce(), delay);
    };

    const initialDelay = phaseRef.current === 'playing' ? 700 : 1200;
    timerId = setTimeout(() => void pollOnce(), initialDelay);

    const onVisibility = () => {
      if (document.visibilityState === 'visible' && timerId) {
        clearTimeout(timerId);
        void pollOnce();
      }
    };
    document.addEventListener('visibilitychange', onVisibility);

    return () => {
      cancelled = true;
      if (timerId) clearTimeout(timerId);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [user, room?.code, applyRoomSnapshot, showToast]);

  const sendAction = useCallback(
    async (payload: Record<string, unknown>) => {
      const code = currentRoomCodeRef.current;
      if (!code) return;

      const res = await apiFetch<{ room?: RoomSnapshot; left?: boolean }>(
        `/api/rooms/${code}/action`,
        {
          method: 'POST',
          body: JSON.stringify(payload),
        }
      );

      if (!res.ok) {
        showToast(res.error);
        return;
      }

      if (res.data.left) {
        currentRoomCodeRef.current = null;
        phaseRef.current = null;
        setRoom(null);
        setActiveRoomCode(null);
        return;
      }

      if (res.data.room) {
        applyRoomSnapshot(res.data.room);
      }
    },
    [applyRoomSnapshot, showToast]
  );

  const handleEnterRoom = useCallback(
    async (code: string) => {
      const res = await apiFetch<{ room: RoomSnapshot }>(`/api/rooms/${code}/join`, {
        method: 'POST',
      });
      if (!res.ok) {
        showToast(res.error);
        return;
      }
      applyRoomSnapshot(res.data.room);
    },
    [applyRoomSnapshot, showToast]
  );

  const handleLeaveRoom = useCallback(async () => {
    const code = currentRoomCodeRef.current;
    currentRoomCodeRef.current = null;
    phaseRef.current = null;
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
    phaseRef.current = null;
    await apiFetch('/api/auth/logout', { method: 'POST' });
    setUser(null);
    setRoom(null);
    setActiveRoomCode(null);
    setSettingsOpen(false);
  }, []);

  const handleSendProp = useCallback(
    (msg: Record<string, unknown>) => {
      void sendAction(msg);
    },
    [sendAction]
  );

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
          onAuthenticated={(u, roomCode) => {
            setUser(u);
            setActiveRoomCode(roomCode);
            if (u.isAdmin) setHasAdmin(true);
          }}
        />
      ) : !room ? (
        <StartScreen
          user={user}
          activeRoomCode={activeRoomCode}
          onEnterRoom={(code) => void handleEnterRoom(code)}
          onOpenSettings={() => setSettingsOpen(true)}
          onLogout={() => void handleLogout()}
        />
      ) : room.phase === 'lobby' ? (
        <LobbyView user={user} room={room} send={handleSendProp} onLeave={() => void handleLeaveRoom()} />
      ) : room.phase === 'playing' ? (
        <GameBoardView
          user={user}
          room={room}
          send={handleSendProp}
          onLeave={() => void handleLeaveRoom()}
        />
      ) : (
        <GameOverView
          user={user}
          room={room}
          send={handleSendProp}
          onLeave={() => void handleLeaveRoom()}
        />
      )}

      {user && settingsOpen && (
        <SettingsModal
          user={user}
          onClose={() => setSettingsOpen(false)}
          onUserUpdated={(updated) => setUser(updated)}
        />
      )}

      {toast && (
        <div className="fixed bottom-4 inset-x-4 sm:inset-x-auto sm:left-1/2 sm:-translate-x-1/2 z-50 rounded-xl bg-rose-950/95 border border-rose-400/70 px-5 py-2.5 text-sm font-medium text-rose-100 shadow-2xl text-center anim-toast-in">
          {toast}
        </div>
      )}
    </>
  );
}
