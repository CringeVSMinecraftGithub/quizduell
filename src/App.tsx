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

  const wsRef = useRef<WebSocket | null>(null);
  const desiredRoomRef = useRef<string | null>(null);
  const prevStageRef = useRef<string | null>(null);
  const prevPhaseRef = useRef<string | null>(null);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    setTimeout(() => {
      setToast((curr) => (curr === msg ? null : curr));
    }, 3500);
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
      }
      setAuthChecked(true);
    });
    return () => {
      active = false;
    };
  }, []);

  // WebSocket lifecycle with auto-reconnect
  useEffect(() => {
    if (!user) {
      if (wsRef.current) {
        wsRef.current.close();
        wsRef.current = null;
      }
      setRoom(null);
      return;
    }

    let closed = false;
    let reconnectTimer: ReturnType<typeof setTimeout> | null = null;

    const connect = () => {
      if (closed) return;
      const backendBase = (import.meta.env.VITE_BACKEND_URL ?? '').trim().replace(/\/$/, '');
      const wsUrl = backendBase
        ? `${backendBase.replace(/^http/, 'ws')}/ws`
        : `${window.location.protocol === 'https:' ? 'wss:' : 'ws:'}//${window.location.host}/ws`;
      const ws = new WebSocket(wsUrl);
      wsRef.current = ws;

      ws.onmessage = (event) => {
        try {
          const msg = JSON.parse(event.data as string) as Record<string, unknown>;
          if (msg.type === 'ws:ready') {
            if (desiredRoomRef.current) {
              ws.send(JSON.stringify({ type: 'room:join', code: desiredRoomRef.current }));
            }
          } else if (msg.type === 'room:state' && msg.room) {
            const snap = msg.room as RoomSnapshot;
            setRoom(snap);
            setActiveRoomCode(snap.code);

            // Sound cues on meaningful transitions
            const stage = snap.activeQuestion?.stage ?? null;
            if (stage !== prevStageRef.current) {
              if (stage === 'answering' && !snap.activeQuestion?.isSteal) playSound('pick');
              else if (stage === 'answering' && snap.activeQuestion?.isSteal) playSound('buzz');
              else if (stage === 'wrong_review') playSound('wrong');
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
          } else if (msg.type === 'room:left') {
            desiredRoomRef.current = null;
            setRoom(null);
            setActiveRoomCode(null);
          } else if (msg.type === 'error' && typeof msg.message === 'string') {
            showToast(msg.message);
          }
        } catch {
          // ignore malformed frame
        }
      };

      ws.onclose = () => {
        if (!closed) {
          reconnectTimer = setTimeout(connect, 1800);
        }
      };
    };

    connect();

    return () => {
      closed = true;
      if (reconnectTimer) clearTimeout(reconnectTimer);
      if (wsRef.current) {
        wsRef.current.close();
        wsRef.current = null;
      }
    };
  }, [user, showToast]);

  const sendWs = useCallback((payload: Record<string, unknown>) => {
    const ws = wsRef.current;
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify(payload));
    }
  }, []);

  const handleEnterRoom = useCallback(
    (code: string) => {
      desiredRoomRef.current = code;
      sendWs({ type: 'room:join', code });
    },
    [sendWs]
  );

  const handleLeaveRoom = useCallback(() => {
    desiredRoomRef.current = null;
    sendWs({ type: 'room:leave' });
    setRoom(null);
    setActiveRoomCode(null);
  }, [sendWs]);

  const handleLogout = useCallback(async () => {
    desiredRoomRef.current = null;
    await apiFetch('/api/auth/logout', { method: 'POST' });
    setUser(null);
    setRoom(null);
    setActiveRoomCode(null);
    setSettingsOpen(false);
  }, []);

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
          onEnterRoom={handleEnterRoom}
          onOpenSettings={() => setSettingsOpen(true)}
          onLogout={handleLogout}
        />
      ) : room.phase === 'lobby' ? (
        <LobbyView user={user} room={room} send={sendWs} onLeave={handleLeaveRoom} />
      ) : room.phase === 'playing' ? (
        <GameBoardView user={user} room={room} send={sendWs} onLeave={handleLeaveRoom} />
      ) : (
        <GameOverView user={user} room={room} send={sendWs} onLeave={handleLeaveRoom} />
      )}

      {user && settingsOpen && (
        <SettingsModal
          user={user}
          onClose={() => setSettingsOpen(false)}
          onUserUpdated={(updated) => setUser(updated)}
        />
      )}

      {toast && (
        <div className="fixed bottom-5 left-1/2 -translate-x-1/2 z-50 rounded-xl bg-rose-950/95 border border-rose-400/70 px-5 py-2.5 text-sm font-medium text-rose-100 shadow-2xl">
          {toast}
        </div>
      )}
    </>
  );
}
