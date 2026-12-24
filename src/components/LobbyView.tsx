import { useEffect, useState } from 'react';
import {
  Ban,
  Check,
  Copy,
  Crown,
  Eye,
  Heart,
  Link2,
  Lock,
  LogOut,
  Pencil,
  Play,
  ShieldCheck,
  Timer,
  Users,
  UserX,
} from 'lucide-react';
import type { PublicUser, RoomMember, RoomSnapshot, TeamId } from '../types';
import { apiFetch } from '../lib/api';
import { PlayerAvatar, RoleBadgeIcon } from '../lib/avatars';
import { QuizDuellLogo } from './QuizDuellLogo';
import { PlayerActionModal } from './PlayerActionModal';
import { SoundToggleButton } from './SoundToggleButton';

interface CategoryOption {
  id: string;
  name: string;
  questionCount: number;
}

interface LobbyViewProps {
  user: PublicUser;
  room: RoomSnapshot;
  send: (msg: Record<string, unknown>) => void;
  onLeave: () => void;
  onToast?: (msg: string, tone?: 'error' | 'success' | 'info') => void;
}

export function LobbyView({ user, room, send, onLeave, onToast }: LobbyViewProps) {
  const isHost = room.hostUserId === user.id;
  const me = room.members.find((m) => m.userId === user.id);
  const [copied, setCopied] = useState(false);
  const [linkCopied, setLinkCopied] = useState(false);
  const [editingTeam, setEditingTeam] = useState<TeamId | null>(null);
  const [teamNameDraft, setTeamNameDraft] = useState('');
  const [allCategories, setAllCategories] = useState<CategoryOption[]>([]);
  const [selectedMember, setSelectedMember] = useState<RoomMember | null>(null);
  const [hostPickTeam, setHostPickTeam] = useState<TeamId>('red');

  useEffect(() => {
    let active = true;
    void apiFetch<{ categories: CategoryOption[] }>('/api/categories').then((res) => {
      if (active && res.ok) setAllCategories(res.data.categories);
    });
    return () => {
      active = false;
    };
  }, [room.settings.mode, isHost]);

  async function copyCode() {
    try {
      await navigator.clipboard.writeText(room.code);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard fallback ignored
    }
  }

  async function copyInviteLink() {
    try {
      const inviteUrl = `${window.location.origin}/?join=${room.code}`;
      await navigator.clipboard.writeText(inviteUrl);
      setLinkCopied(true);
      onToast?.('Einladungslink kopiert!', 'success');
      setTimeout(() => setLinkCopied(false), 2000);
    } catch {
      onToast?.('Link konnte nicht kopiert werden.', 'error');
    }
  }

  function startEditTeamName(teamId: TeamId) {
    setEditingTeam(teamId);
    setTeamNameDraft(teamId === 'red' ? room.teams.red.name : room.teams.blue.name);
  }

  function saveTeamName(teamId: TeamId) {
    const clean = teamNameDraft.trim();
    if (clean.length < 2) {
      onToast?.('Teamname muss mindestens 2 Zeichen lang sein.', 'error');
      return;
    }
    send({ type: 'lobby:set_team_name', team: teamId, name: clean });
    setEditingTeam(null);
  }

  function toggleCategory(catId: string) {
    const current = room.settings.selectedCategoryIds;
    if (current.includes(catId)) {
      if (current.length <= 1) return;
      send({
        type: 'lobby:update_settings',
        selectedCategoryIds: current.filter((id) => id !== catId),
      });
    } else if (current.length < 6) {
      send({
        type: 'lobby:update_settings',
        selectedCategoryIds: [...current, catId],
      });
    }
  }

  function handleMemberClick(m: RoomMember) {
    if (m.userId === user.id) return;
    setSelectedMember(m);
  }

  function toggleTeamCategory(catId: string, team: TeamId) {
    send({ type: 'lobby:toggle_team_category', categoryId: catId, team });
  }

  const redMembers = room.members.filter((m) => m.isPlaying && m.team === 'red');
  const blueMembers = room.members.filter((m) => m.isPlaying && m.team === 'blue');
  const spectators = room.members.filter((m) => !m.isPlaying);
  const redCatIds = room.settings.teamCategoryIds?.red ?? [];
  const blueCatIds = room.settings.teamCategoryIds?.blue ?? [];
  const activePickTeam: TeamId | null =
    room.settings.mode === 'team'
      ? me?.isPlaying && (me.team === 'red' || me.team === 'blue')
        ? me.team
        : isHost
          ? hostPickTeam
          : null
      : null;

  return (
    <div className="min-h-dvh studio-bg flex flex-col">
      <header className="w-full max-w-6xl mx-auto px-4 sm:px-5 py-3 sm:py-4 flex flex-wrap items-center justify-between gap-3 border-b border-slate-800/70">
        <div className="flex items-center gap-3 sm:gap-4">
          <QuizDuellLogo size="sm" />
          <div className="h-6 w-px bg-slate-700/80 hidden sm:block" />
          <button
            type="button"
            onClick={copyCode}
            className="flex items-center gap-2 px-3 sm:px-4 py-1.5 rounded-xl bg-[#0b162c] border border-sky-400/50 hover:border-sky-300 transition-colors cursor-pointer min-h-[40px]"
            title="Raumcode kopieren"
          >
            <span className="hidden sm:inline text-xs text-slate-400 font-medium">Code</span>
            <span className="font-mono text-lg sm:text-xl font-bold tracking-[0.18em] sm:tracking-[0.22em] text-white tabular-nums">
              {room.code}
            </span>
            {copied ? (
              <Check className="w-4 h-4 text-emerald-400" />
            ) : (
              <Copy className="w-4 h-4 text-sky-300" />
            )}
          </button>
          <button
            type="button"
            onClick={copyInviteLink}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#0b162c] border border-slate-700 hover:border-sky-400/70 text-xs sm:text-sm font-medium text-slate-200 hover:text-white transition-colors cursor-pointer min-h-[40px]"
            title="Einladungslink kopieren"
          >
            {linkCopied ? (
              <Check className="w-4 h-4 text-emerald-400 shrink-0" />
            ) : (
              <Link2 className="w-4 h-4 text-sky-300 shrink-0" />
            )}
            <span className="hidden sm:inline">{linkCopied ? 'Link kopiert' : 'Link'}</span>
          </button>
        </div>

        <div className="flex items-center gap-2 sm:gap-3">
          <span className="text-xs sm:text-sm text-slate-300 tabular-nums whitespace-nowrap">
            {room.members.length}/8 Personen
          </span>
          <SoundToggleButton />
          <button
            type="button"
            onClick={onLeave}
            className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#0d1a33] border border-slate-700 hover:border-rose-400/70 text-xs sm:text-sm font-medium text-slate-200 hover:text-white cursor-pointer whitespace-nowrap min-h-[40px]"
          >
            <LogOut className="w-4 h-4" />
            <span>Verlassen</span>
          </button>
        </div>
      </header>

      <main className="flex-1 w-full max-w-6xl mx-auto px-4 sm:px-5 py-5 sm:py-7 grid grid-cols-1 lg:grid-cols-12 gap-5 sm:gap-6 anim-fade-up">
        {/* Left: Players / Teams view */}
        <section className={`${isHost ? 'lg:col-span-7' : 'lg:col-span-12 max-w-3xl mx-auto w-full'} space-y-5`}>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h1 className="text-2xl font-bold text-white">
                {room.settings.mode === 'team' ? 'Team-Lobby' : 'Lobby'}
              </h1>
              <p className="text-sm text-slate-400 mt-0.5">
                {room.settings.mode === 'team' ? 'Team vs. Team (max. 4 pro Team)' : 'Spieler gegen Spieler'}
                {' · '}
                {room.settings.answerTimeSec} Sek. Antwortzeit
                {' · '}
                {room.settings.livesPerActor} Leben
              </p>
            </div>

            {me?.isPlaying && !me.isHost && (
              <button
                type="button"
                onClick={() => send({ type: 'lobby:set_ready', ready: !me.ready })}
                className={`px-6 py-2.5 rounded-xl font-bold text-sm transition-all cursor-pointer whitespace-nowrap flex items-center gap-2 min-h-[44px] ${
                  me.ready
                    ? 'bg-emerald-600 hover:bg-emerald-500 text-white border border-emerald-300 shadow-[0_0_20px_rgba(16,185,129,0.35)]'
                    : 'bg-[#1a4380] hover:bg-[#2356a3] text-white border border-sky-400/70'
                }`}
              >
                <Check className="w-4 h-4" />
                {me.ready ? 'Bereit!' : 'Auf Bereit schalten'}
              </button>
            )}
          </div>

          {room.settings.mode === 'team' ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {(['red', 'blue'] as TeamId[]).map((teamId) => {
                const list = teamId === 'red' ? redMembers : blueMembers;
                const isRed = teamId === 'red';
                const canJoin = Boolean(me?.isPlaying && me.team !== teamId && list.length < 4);
                return (
                  <div
                    key={teamId}
                    className={`rounded-2xl p-5 bg-[#0b162c]/95 border ${
                      isRed ? 'border-rose-500/60' : 'border-sky-500/60'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 mb-4">
                      {editingTeam === teamId ? (
                        <form
                          onSubmit={(e) => {
                            e.preventDefault();
                            saveTeamName(teamId);
                          }}
                          className="flex items-center gap-1.5 flex-1 min-w-0"
                        >
                          <input
                            type="text"
                            autoFocus
                            minLength={2}
                            maxLength={24}
                            value={teamNameDraft}
                            onChange={(e) => setTeamNameDraft(e.target.value)}
                            className="flex-1 min-w-0 rounded-lg bg-[#060c1a] border border-sky-400 px-2.5 py-1 text-sm font-bold text-white focus:outline-none"
                          />
                          <button
                            type="submit"
                            className="p-1.5 rounded-lg bg-emerald-600 text-white cursor-pointer shrink-0"
                            title="Teamname speichern"
                          >
                            <Check className="w-3.5 h-3.5" />
                          </button>
                        </form>
                      ) : (
                        <div className="flex items-center gap-1.5 min-w-0">
                          <h2 className={`text-lg font-bold truncate ${isRed ? 'text-rose-300' : 'text-sky-300'}`}>
                            {isRed ? room.teams.red.name : room.teams.blue.name}
                          </h2>
                          {(isHost || me?.team === teamId) && (
                            <button
                              type="button"
                              onClick={() => startEditTeamName(teamId)}
                              className="p-1 rounded-md text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer shrink-0"
                              title="Teamname ändern"
                              aria-label="Teamname ändern"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      )}
                      <span className="text-xs text-slate-400 tabular-nums shrink-0">{list.length}/4 Spieler</span>
                    </div>
                    <div className="space-y-2.5 min-h-[120px]">
                      {list.length === 0 ? (
                        <p className="text-sm text-slate-500 py-6 text-center">Noch keine Spieler</p>
                      ) : (
                        list.map((m) => {
                          const isOther = m.userId !== user.id;
                          return (
                            <div
                              key={m.userId}
                              className={`flex items-center justify-between gap-2 rounded-xl bg-[#060c1a] border border-slate-800 px-3 py-2.5 transition-colors ${
                                isOther ? 'hover:border-sky-500/50' : ''
                              }`}
                            >
                              <button
                                type="button"
                                disabled={!isOther}
                                onClick={() => handleMemberClick(m)}
                                className={`flex items-center gap-2.5 min-w-0 text-left ${
                                  isOther ? 'cursor-pointer' : 'cursor-default'
                                }`}
                                title={isOther ? 'Aktionen / Melden' : undefined}
                              >
                                <PlayerAvatar src={m.avatarUrl} name={m.name} size="xs" />
                                <span className="font-medium text-white truncate flex items-center gap-1.5">
                                  <span className="truncate">{m.name}</span>
                                  {m.userId === user.id ? ' (Du)' : ''}
                                  <RoleBadgeIcon role={m.role} size="xs" />
                                  {m.isHost && <Crown className="w-3.5 h-3.5 text-amber-400 shrink-0" />}
                                </span>
                              </button>
                              <div className="flex items-center gap-1.5 shrink-0">
                                {isHost && isOther && (
                                  <>
                                    <button
                                      type="button"
                                      onClick={() => send({ type: 'lobby:kick_member', userId: m.userId })}
                                      className="p-1.5 rounded-lg text-amber-300 hover:bg-amber-950/70 cursor-pointer"
                                      title="Aus Raum werfen"
                                      aria-label={`${m.name} aus Raum werfen`}
                                    >
                                      <UserX className="w-3.5 h-3.5" />
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => send({ type: 'lobby:ban_member', userId: m.userId })}
                                      className="p-1.5 rounded-lg text-rose-400 hover:bg-rose-950/70 cursor-pointer"
                                      title="Aus Raum sperren"
                                      aria-label={`${m.name} aus Raum sperren`}
                                    >
                                      <Ban className="w-3.5 h-3.5" />
                                    </button>
                                  </>
                                )}
                                <span
                                  className={`text-xs font-semibold whitespace-nowrap ${
                                    m.isHost
                                      ? 'text-amber-300'
                                      : m.ready
                                        ? 'text-emerald-400'
                                        : 'text-slate-400'
                                  }`}
                                >
                                  {m.isHost ? 'Host' : m.ready ? 'Bereit' : 'Wartet'}
                                </span>
                              </div>
                            </div>
                          );
                        })
                      )}
                    </div>
                    {canJoin && (
                      <button
                        type="button"
                        onClick={() => send({ type: 'lobby:set_team', team: teamId })}
                        className={`mt-4 w-full py-2 rounded-xl text-sm font-semibold cursor-pointer transition-colors ${
                          isRed
                            ? 'bg-rose-950/70 hover:bg-rose-900/80 border border-rose-500/50 text-rose-100'
                            : 'bg-sky-950/70 hover:bg-sky-900/80 border border-sky-500/50 text-sky-100'
                        }`}
                      >
                        In dieses Team wechseln
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="rounded-2xl bg-[#0b162c]/95 border border-slate-700/70 p-5">
              <div className="flex items-center justify-between mb-3">
                <h2 className="text-base font-bold text-slate-200 flex items-center gap-2">
                  <Users className="w-4 h-4 text-sky-300" />
                  Teilnehmer
                </h2>
                <span className="text-xs text-slate-400 tabular-nums">
                  {room.members.filter((m) => m.isPlaying).length} aktiv
                </span>
              </div>
              <div className="divide-y divide-slate-800/80">
                {room.members.filter((m) => m.isPlaying).length === 0 ? (
                  <p className="text-sm text-slate-400 py-8 text-center">
                    Warte auf Spieler, die über den Code {room.code} beitreten…
                  </p>
                ) : (
                  room.members
                    .filter((m) => m.isPlaying)
                    .map((m) => {
                      const isOther = m.userId !== user.id;
                      return (
                        <div
                          key={m.userId}
                          className="flex items-center justify-between gap-3 py-3"
                        >
                          <button
                            type="button"
                            disabled={!isOther}
                            onClick={() => handleMemberClick(m)}
                            className={`flex items-center gap-3 min-w-0 text-left rounded-lg py-0.5 px-1 -ml-1 transition-colors ${
                              isOther ? 'hover:bg-slate-800/60 cursor-pointer' : 'cursor-default'
                            }`}
                            title={isOther ? 'Aktionen / Melden' : undefined}
                          >
                            <PlayerAvatar src={m.avatarUrl} name={m.name} size="sm" />
                            <div className="min-w-0">
                              <p className="font-semibold text-white truncate flex items-center gap-1.5">
                                <span className="truncate">{m.name}</span>
                                {m.userId === user.id ? ' (Du)' : ''}
                                <RoleBadgeIcon role={m.role} size="xs" />
                                {m.isHost && <Crown className="w-3.5 h-3.5 text-amber-400 shrink-0" />}
                              </p>
                              <p className="text-xs text-slate-400 truncate">
                                @{m.username}
                                {m.isHost ? ' · Host & Spieler' : ''}
                              </p>
                            </div>
                          </button>
                          <div className="flex items-center gap-2 shrink-0">
                            {isHost && isOther && (
                              <div className="flex items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => send({ type: 'lobby:kick_member', userId: m.userId })}
                                  className="p-1.5 rounded-lg bg-amber-950/60 border border-amber-500/40 text-amber-200 hover:bg-amber-900/80 cursor-pointer"
                                  title="Aus Raum werfen"
                                  aria-label={`${m.name} aus Raum werfen`}
                                >
                                  <UserX className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => send({ type: 'lobby:ban_member', userId: m.userId })}
                                  className="p-1.5 rounded-lg bg-rose-950/70 border border-rose-500/50 text-rose-200 hover:bg-rose-900/80 cursor-pointer"
                                  title="Aus Raum sperren"
                                  aria-label={`${m.name} aus Raum sperren`}
                                >
                                  <Ban className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            )}
                            <span
                              className={`text-xs sm:text-sm font-semibold whitespace-nowrap ${
                                m.isHost
                                  ? 'text-amber-300'
                                  : m.ready
                                    ? 'text-emerald-400'
                                    : 'text-slate-400'
                              }`}
                            >
                              {m.isHost ? 'Host' : m.ready ? 'Bereit' : 'Nicht bereit'}
                            </span>
                          </div>
                        </div>
                      );
                    })
                )}
              </div>
              <p className="mt-3 text-[11px] text-slate-500">
                Tipp: Klicke auf einen anderen Spieler, um ihn zu melden.
              </p>
            </div>
          )}

          {room.settings.mode === 'team' && allCategories.length > 0 && (
            <div className="rounded-2xl bg-[#0b162c]/95 border border-slate-700/70 p-4 sm:p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-base font-bold text-white">Team-Kategorienwahl</h2>
                  <p className="text-xs text-slate-400 mt-0.5">
                    Jedes Team wählt genau 3 eigene Kategorien – keine Kategorie kann doppelt gewählt werden.
                  </p>
                </div>
                <div className="flex items-center gap-2 text-xs font-bold tabular-nums">
                  <span className="px-2.5 py-1 rounded-lg bg-rose-950/70 border border-rose-500/50 text-rose-200">
                    {room.teams.red.name}: {redCatIds.length}/3
                  </span>
                  <span className="px-2.5 py-1 rounded-lg bg-sky-950/70 border border-sky-500/50 text-sky-200">
                    {room.teams.blue.name}: {blueCatIds.length}/3
                  </span>
                </div>
              </div>

              {isHost && !me?.isPlaying && (
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs text-slate-400">Als Host wählen für:</span>
                  <button
                    type="button"
                    onClick={() => setHostPickTeam('red')}
                    className={`px-3 py-1 rounded-lg text-xs font-semibold border cursor-pointer transition-colors ${
                      hostPickTeam === 'red'
                        ? 'bg-rose-600 border-rose-300 text-white'
                        : 'bg-[#060c1a] border-slate-700 text-slate-300 hover:text-white'
                    }`}
                  >
                    {room.teams.red.name}
                  </button>
                  <button
                    type="button"
                    onClick={() => setHostPickTeam('blue')}
                    className={`px-3 py-1 rounded-lg text-xs font-semibold border cursor-pointer transition-colors ${
                      hostPickTeam === 'blue'
                        ? 'bg-sky-600 border-sky-300 text-white'
                        : 'bg-[#060c1a] border-slate-700 text-slate-300 hover:text-white'
                    }`}
                  >
                    {room.teams.blue.name}
                  </button>
                </div>
              )}

              {activePickTeam && (
                <p className="text-xs font-medium text-slate-300">
                  Du wählst aktuell für{' '}
                  <span className={activePickTeam === 'red' ? 'text-rose-300 font-bold' : 'text-sky-300 font-bold'}>
                    {activePickTeam === 'red' ? room.teams.red.name : room.teams.blue.name}
                  </span>
                  {(() => {
                    const count = activePickTeam === 'red' ? redCatIds.length : blueCatIds.length;
                    return count >= 3
                      ? ' (voll – klicke eine gewählte Kategorie zum Abwählen).'
                      : ` (${3 - count} weitere wählen).`;
                  })()}
                </p>
              )}

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                {allCategories.map((cat) => {
                  const inRed = redCatIds.includes(cat.id);
                  const inBlue = blueCatIds.includes(cat.id);
                  const pickedBy: TeamId | null = inRed ? 'red' : inBlue ? 'blue' : null;
                  const isMine = activePickTeam !== null && pickedBy === activePickTeam;
                  const isOther = activePickTeam !== null && pickedBy !== null && pickedBy !== activePickTeam;
                  const myListFull =
                    activePickTeam === 'red'
                      ? redCatIds.length >= 3
                      : activePickTeam === 'blue'
                        ? blueCatIds.length >= 3
                        : true;
                  const canClick = activePickTeam !== null && !isOther && (isMine || !myListFull);

                  return (
                    <button
                      key={cat.id}
                      type="button"
                      disabled={!canClick}
                      onClick={() => {
                        if (activePickTeam && canClick) {
                          toggleTeamCategory(cat.id, activePickTeam);
                        }
                      }}
                      className={`px-3 py-2.5 rounded-xl text-xs font-semibold border transition-all text-left flex items-center justify-between gap-2 min-h-[44px] ${
                        inRed
                          ? 'bg-rose-950/75 border-rose-400 text-rose-100'
                          : inBlue
                            ? 'bg-sky-950/75 border-sky-400 text-sky-100'
                            : 'bg-[#060c1a] border-slate-700 text-slate-300'
                      } ${
                        canClick
                          ? 'cursor-pointer hover:brightness-115'
                          : 'cursor-not-allowed opacity-70'
                      }`}
                    >
                      <span className="line-clamp-2 leading-tight">{cat.name}</span>
                      {pickedBy ? (
                        <span
                          className={`shrink-0 inline-flex items-center gap-1 text-[10px] font-bold px-1.5 py-0.5 rounded ${
                            pickedBy === 'red'
                              ? 'bg-rose-600/80 text-white'
                              : 'bg-sky-600/80 text-white'
                          }`}
                        >
                          {isOther ? <Lock className="w-2.5 h-2.5" /> : <Check className="w-2.5 h-2.5" />}
                          {pickedBy === 'red' ? 'Rot' : 'Blau'}
                        </span>
                      ) : null}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {spectators.length > 0 && (
            <div className="rounded-xl bg-[#091224] border border-slate-800 px-4 py-3 flex flex-wrap items-center gap-3 text-sm text-slate-300">
              <Eye className="w-4 h-4 text-amber-400 shrink-0" />
              <span className="font-medium text-slate-200">Host / Zuschauer:</span>
              <div className="flex flex-wrap items-center gap-2.5">
                {spectators.map((s) => {
                  const isOther = s.userId !== user.id;
                  return (
                    <button
                      key={s.userId}
                      type="button"
                      disabled={!isOther}
                      onClick={() => handleMemberClick(s)}
                      className={`inline-flex items-center gap-1.5 text-slate-200 rounded-full pr-2 py-0.5 transition-colors ${
                        isOther ? 'hover:bg-slate-800/80 cursor-pointer' : 'cursor-default'
                      }`}
                    >
                      <PlayerAvatar src={s.avatarUrl} name={s.name} size="xs" />
                      <span>{s.name}</span>
                      <RoleBadgeIcon role={s.role} size="xs" />
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {isHost && room.bannedUsers.length > 0 && (
            <div className="rounded-xl bg-rose-950/35 border border-rose-500/40 p-4 space-y-2.5">
              <h3 className="text-sm font-bold text-rose-200 flex items-center gap-2">
                <Ban className="w-4 h-4 shrink-0" />
                Gesperrte Spieler in diesem Raum ({room.bannedUsers.length})
              </h3>
              <div className="divide-y divide-rose-500/20">
                {room.bannedUsers.map((b) => (
                  <div key={b.userId} className="py-2 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-white truncate">{b.name}</p>
                      <p className="text-xs text-rose-200/70 font-mono truncate">@{b.username}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => send({ type: 'lobby:unban_member', userId: b.userId })}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#0b162c] border border-emerald-400/60 text-emerald-200 hover:bg-emerald-950/70 text-xs font-semibold cursor-pointer shrink-0"
                    >
                      <ShieldCheck className="w-3.5 h-3.5" />
                      Entsperren
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {!isHost && (
            <div className="text-center text-sm text-slate-400 pt-2">
              {room.allReadyToStart
                ? 'Alle sind bereit. Der Host startet gleich das Spiel.'
                : room.startBlockReason ?? 'Warte auf den Host…'}
            </div>
          )}
        </section>

        {/* Right: Host settings panel */}
        {isHost && (
          <aside className="lg:col-span-5 space-y-5">
            <div className="rounded-2xl bg-[#0b162c]/95 border border-rose-500/40 p-6 space-y-5 shadow-xl">
              <div className="flex items-center gap-2 text-rose-300 font-bold text-lg">
                <Crown className="w-5 h-5 text-amber-400" />
                <span>Host-Einstellungen</span>
              </div>

              {/* Host Role */}
              <div>
                <p className="text-sm font-medium text-slate-200 mb-2">Deine Rolle</p>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => send({ type: 'lobby:update_settings', hostPlays: false })}
                    className={`py-2.5 px-3 rounded-xl text-sm font-semibold border cursor-pointer transition-colors ${
                      !room.settings.hostPlays
                        ? 'bg-[#b31234] border-[#ff4267] text-white'
                        : 'bg-[#060c1a] border-slate-700 text-slate-300 hover:text-white'
                    }`}
                  >
                    Nur Host
                  </button>
                  <button
                    type="button"
                    onClick={() => send({ type: 'lobby:update_settings', hostPlays: true })}
                    className={`py-2.5 px-3 rounded-xl text-sm font-semibold border cursor-pointer transition-colors ${
                      room.settings.hostPlays
                        ? 'bg-[#1a4380] border-sky-400 text-white'
                        : 'bg-[#060c1a] border-slate-700 text-slate-300 hover:text-white'
                    }`}
                  >
                    Host & Spieler
                  </button>
                </div>
              </div>

              {/* Game Mode */}
              <div>
                <div className="flex items-center justify-between mb-2">
                  <p className="text-sm font-medium text-slate-200">Spielmodus</p>
                  {!room.canSwitchToTeam && (
                    <span className="text-xs text-slate-400">Team-Modus ab 3 Personen</span>
                  )}
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => send({ type: 'lobby:update_settings', mode: 'ffa' })}
                    className={`py-2.5 px-3 rounded-xl text-sm font-semibold border cursor-pointer transition-colors ${
                      room.settings.mode === 'ffa'
                        ? 'bg-[#1a4380] border-sky-400 text-white'
                        : 'bg-[#060c1a] border-slate-700 text-slate-300 hover:text-white'
                    }`}
                  >
                    Spieler vs. Spieler
                  </button>
                  <button
                    type="button"
                    disabled={!room.canSwitchToTeam}
                    onClick={() => send({ type: 'lobby:update_settings', mode: 'team' })}
                    className={`py-2.5 px-3 rounded-xl text-sm font-semibold border transition-colors ${
                      room.settings.mode === 'team'
                        ? 'bg-[#b31234] border-[#ff4267] text-white cursor-pointer'
                        : 'bg-[#060c1a] border-slate-700 text-slate-300 enabled:hover:text-white enabled:cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed'
                    }`}
                  >
                    Team vs. Team
                  </button>
                </div>
              </div>

              {/* Answer Time */}
              <div>
                <div className="flex items-center justify-between mb-2">
                  <label htmlFor="setting-time" className="text-sm font-medium text-slate-200 flex items-center gap-1.5">
                    <Timer className="w-4 h-4 text-sky-300" />
                    Antwortzeit
                  </label>
                  <span className="text-sm font-mono font-bold text-white tabular-nums">
                    {room.settings.answerTimeSec} Sek.
                  </span>
                </div>
                <div className="grid grid-cols-5 gap-1.5">
                  {[15, 20, 25, 30, 45].map((sec) => (
                    <button
                      key={sec}
                      type="button"
                      onClick={() => send({ type: 'lobby:update_settings', answerTimeSec: sec })}
                      className={`py-2 rounded-lg text-sm font-semibold tabular-nums cursor-pointer border transition-colors ${
                        room.settings.answerTimeSec === sec
                          ? 'bg-sky-500 text-slate-950 border-sky-300'
                          : 'bg-[#060c1a] text-slate-300 border-slate-700 hover:border-slate-500'
                      }`}
                    >
                      {sec}s
                    </button>
                  ))}
                </div>
              </div>

              {/* Lives */}
              <div>
                <div className="flex items-center justify-between mb-2">
                  <span className="text-sm font-medium text-slate-200 flex items-center gap-1.5">
                    <Heart className="w-4 h-4 text-rose-400" />
                    {room.settings.mode === 'team' ? 'Leben pro Team' : 'Leben pro Spieler'}
                  </span>
                  <span className="text-sm font-mono font-bold text-white tabular-nums">
                    {room.settings.livesPerActor}
                  </span>
                </div>
                <div className="grid grid-cols-5 gap-1.5">
                  {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((l) => (
                    <button
                      key={l}
                      type="button"
                      onClick={() => send({ type: 'lobby:update_settings', livesPerActor: l })}
                      className={`py-2 rounded-lg text-sm font-semibold tabular-nums cursor-pointer border transition-colors ${
                        room.settings.livesPerActor === l
                          ? 'bg-rose-600 text-white border-rose-300'
                          : 'bg-[#060c1a] text-slate-300 border-slate-700 hover:border-slate-500'
                      }`}
                    >
                      {l}
                    </button>
                  ))}
                </div>
              </div>

              {/* Room Visibility */}
              <div>
                <div className="flex items-center justify-between mb-2">
                  <span className="text-sm font-medium text-slate-200">Raum-Sichtbarkeit</span>
                  <span className="text-xs text-slate-400">
                    {room.settings.isPublic !== false ? 'In der Liste sichtbar' : 'Nur per Code'}
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => send({ type: 'lobby:update_settings', isPublic: true })}
                    className={`py-2 px-3 rounded-xl text-xs sm:text-sm font-semibold border cursor-pointer transition-colors ${
                      room.settings.isPublic !== false
                        ? 'bg-[#1a4380] border-sky-400 text-white'
                        : 'bg-[#060c1a] border-slate-700 text-slate-300 hover:text-white'
                    }`}
                  >
                    Öffentlich
                  </button>
                  <button
                    type="button"
                    onClick={() => send({ type: 'lobby:update_settings', isPublic: false })}
                    className={`py-2 px-3 rounded-xl text-xs sm:text-sm font-semibold border cursor-pointer transition-colors ${
                      room.settings.isPublic === false
                        ? 'bg-slate-800 border-slate-400 text-white'
                        : 'bg-[#060c1a] border-slate-700 text-slate-300 hover:text-white'
                    }`}
                  >
                    Privat
                  </button>
                </div>
              </div>

              {/* Category Selection (FFA only — in Team mode both teams pick directly in the main panel) */}
              {room.settings.mode === 'ffa' && allCategories.length > 0 && (
                <div>
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-sm font-medium text-slate-200">Kategorien</span>
                    <span className="text-xs text-slate-400 tabular-nums">
                      {room.settings.selectedCategoryIds.length}/6 gewählt
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {allCategories.map((cat) => {
                      const active = room.settings.selectedCategoryIds.includes(cat.id);
                      return (
                        <button
                          key={cat.id}
                          type="button"
                          onClick={() => toggleCategory(cat.id)}
                          className={`px-3 py-1.5 rounded-lg text-xs font-semibold border cursor-pointer transition-colors ${
                            active
                              ? 'bg-[#1a4380] border-sky-400 text-white'
                              : 'bg-[#060c1a] border-slate-700 text-slate-400 hover:text-slate-200'
                          }`}
                        >
                          {cat.name}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              <div className="pt-2 border-t border-slate-800 space-y-2.5">
                {!room.allReadyToStart && room.startBlockReason && (
                  <p className="text-xs text-amber-300 text-center">{room.startBlockReason}</p>
                )}
                <button
                  type="button"
                  disabled={!room.allReadyToStart}
                  onClick={() => send({ type: 'lobby:start' })}
                  className="w-full flex items-center justify-center gap-2 py-3.5 px-5 rounded-xl font-bold text-base text-white transition-all cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed cat-tile enabled:hover:brightness-110"
                >
                  <Play className="w-5 h-5 fill-current" />
                  Runde starten
                </button>
              </div>
            </div>
          </aside>
        )}
      </main>

      {selectedMember && (
        <PlayerActionModal
          member={selectedMember}
          roomCode={room.code}
          isHost={isHost}
          isLobby={true}
          onClose={() => setSelectedMember(null)}
          onKick={(userId) => send({ type: 'lobby:kick_member', userId })}
          onBan={(userId) => send({ type: 'lobby:ban_member', userId })}
          onReported={(msg) => onToast?.(msg, 'success')}
        />
      )}
    </div>
  );
}
