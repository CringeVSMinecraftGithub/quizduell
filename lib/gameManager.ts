import {
  POINT_VALUES,
  type ActiveQuestionState,
  type AdminRoomSummary,
  type BoardCell,
  type CategoryRecord,
  type GameMode,
  type PointValue,
  type PublicRoomSummary,
  type PublicUser,
  type QuestionRecord,
  type QuestionVerdict,
  type RoomBannedUser,
  type RoomMember,
  type RoomPhase,
  type RoomRankingEntry,
  type RoomSnapshot,
  type TeamId,
  type TeamState,
  type UserRole,
} from '../src/types';
import { db } from './db';
import { getStore } from './redis';
import { generateId, generateRoomCode, isAnswerMatch } from './utils';

const MAX_MEMBERS = 8;
const MAX_TEAM_SIZE = 4;
const ROOM_TTL_SECONDS = 60 * 60 * 24; // 24 hours
const WRONG_REVIEW_MS = 8500;
const BUZZ_WINDOW_MS = 12000;
const RESOLVED_DISPLAY_MS = 3200;
const CHALLENGE_APPROVED_MS = 3800;
const CHALLENGE_REJECTED_MS = 2800;
const PRESENCE_STALE_MS = 12000;
const CONNECTED_WINDOW_MS = 20000;
const PUBLIC_ROOM_INACTIVE_MS = 5 * 60 * 1000; // Hide from public list after 5 min inactivity
const STALE_ROOM_CLEANUP_MS = 2 * 60 * 60 * 1000; // Purge abandoned rooms after 2 hours inactivity

const roomKey = (code: string) => `qd:room:${code}`;
const ROOMS_INDEX_KEY = 'qd:rooms_index';
const roomLockKey = (code: string) => `qd:lock:room:${code}`;
const userRoomKey = (userId: string) => `qd:user_room:${userId}`;
const buzzLockKey = (code: string, cellKey: string, attemptCount: number) =>
  `qd:buzz:${code}:${cellKey}:${attemptCount}`;

function shuffleCopy<T>(items: T[]): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

async function withRoomLock<T>(code: string, fn: () => Promise<T>): Promise<T> {
  const store = getStore();
  const key = roomLockKey(code);
  const token = generateId('lk');
  let acquired = false;

  for (let attempt = 0; attempt < 18; attempt++) {
    const ok = await store.set(key, token, { nx: true, ex: 5 });
    if (ok === 'OK') {
      acquired = true;
      break;
    }
    const waitMs = 45 + Math.floor(Math.random() * 55);
    await new Promise((r) => setTimeout(r, waitMs));
  }

  if (!acquired) {
    throw new Error('ROOM_BUSY');
  }

  try {
    return await fn();
  } finally {
    try {
      const current = await store.get<string>(key);
      if (current === token) {
        await store.del(key);
      }
    } catch {
      // Lock auto-expires after 5s
    }
  }
}

interface InternalQuestion {
  cellKey: string;
  categoryId: string;
  categoryName: string;
  points: PointValue;
  prompt: string;
  answer: string;
  acceptedAnswers: string[];
  options?: string[];
  flagCode?: string;
  imageUrl?: string;
}

interface StoredMember extends RoomMember {
  lastSeenMs: number;
}

interface StoredActiveQuestion extends ActiveQuestionState {
  sourceQuestion: InternalQuestion;
}

interface StoredRoom {
  code: string;
  version: number;
  createdAtMs?: number;
  phase: RoomPhase;
  hostUserId: string;
  settings: {
    mode: GameMode;
    answerTimeSec: number;
    livesPerActor: number;
    selectedCategoryIds: string[];
    teamCategoryIds?: Record<TeamId, string[]>;
    hostPlays: boolean;
    isPublic?: boolean;
  };
  members: StoredMember[];
  bannedUsers?: RoomBannedUser[];
  teams: Record<TeamId, TeamState>;
  boardCategories: { id: string; name: string; pickedByTeam?: TeamId }[];
  boardQuestions: Record<string, InternalQuestion>;
  board: BoardCell[];
  turnOrder: string[];
  turnIndex: number;
  activeQuestion: StoredActiveQuestion | null;
  usedQuestionIds?: string[];
  lastRoundQuestionIds?: string[];
  matchId?: string;
  statsRecorded?: boolean;
  roundNumber: number;
  lastEventBanner: { text: string; tone: 'success' | 'error' | 'info'; id: string } | null;
}

async function recordMatchAndStatsIfNeeded(room: StoredRoom): Promise<void> {
  if (room.phase !== 'gameover' || room.statsRecorded) return;
  // Require at least one resolved cell or score/life change so instantly aborted games do not pollute stats
  const hasActivity =
    room.board.some((c) => c.used) ||
    room.members.some((m) => m.isPlaying && (m.score !== 0 || m.lives < m.maxLives)) ||
    room.teams.red.score !== 0 ||
    room.teams.blue.score !== 0 ||
    room.teams.red.lives < room.teams.red.maxLives ||
    room.teams.blue.lives < room.teams.blue.maxLives;
  if (!hasActivity) {
    room.statsRecorded = true;
    return;
  }

  const store = getStore();
  const matchId = room.matchId || `match_${room.code}_${room.roundNumber}`;
  const onceKey = `qd:match_once:${matchId}`;
  const acquired = await store.set(onceKey, '1', { nx: true, ex: 60 * 60 * 24 });
  room.statsRecorded = true;
  if (acquired !== 'OK') return;

  const rankings = buildRankings(room);
  const winner = rankings[0] ?? null;
  const playingMembers = getPlayingMembers(room);

  // Determine winning user IDs (handle ties cleanly)
  const topScore = winner ? winner.score : null;
  const winningActorIds = new Set(
    topScore !== null ? rankings.filter((r) => r.score === topScore).map((r) => r.actorId) : []
  );

  const matchRecord = {
    id: generateId('m'),
    roomCode: room.code,
    mode: room.settings.mode,
    roundNumber: room.roundNumber,
    winnerLabel: winner?.label ?? null,
    winnerActorId: winner?.actorId ?? null,
    playerUserIds: playingMembers.map((m) => m.userId),
    rankings: rankings.map((r) => ({
      actorId: r.actorId,
      label: r.label,
      score: r.score,
      memberNames: r.memberNames,
      ...(r.team ? { team: r.team } : {}),
    })),
    playedAt: new Date().toISOString(),
  };

  const statTasks = playingMembers.map((m) => {
    const actorId = getActorIdForMember(room, m);
    const won = actorId ? winningActorIds.has(actorId) : false;
    const score =
      room.settings.mode === 'team' && m.team
        ? (room.teams[m.team]?.score ?? 0)
        : m.score;
    return db.incrementUserStats(m.userId, {
      gamesPlayed: 1,
      gamesWon: won ? 1 : 0,
      totalPoints: Math.max(0, score),
      highScoreCandidate: score,
    });
  });

  await Promise.all([db.recordMatch(matchRecord), ...statTasks]);
}

function getTargetUserIdsForActor(room: StoredRoom, actorId: string, preferredUserId?: string): string[] {
  if (preferredUserId) return [preferredUserId];
  if (room.settings.mode === 'team') {
    return room.members.filter((m) => m.isPlaying && m.team === actorId).map((m) => m.userId);
  }
  return [actorId];
}

function parseRoom(raw: unknown): StoredRoom | null {
  if (!raw) return null;
  if (typeof raw === 'string') {
    try {
      return JSON.parse(raw) as StoredRoom;
    } catch {
      return null;
    }
  }
  return raw as StoredRoom;
}

function createTeamState(id: TeamId, name: string, lives: number): TeamState {
  return {
    id,
    name,
    score: 0,
    lives,
    maxLives: lives,
    challengeAvailable: true,
  };
}

function emitBanner(room: StoredRoom, text: string, tone: 'success' | 'error' | 'info'): void {
  room.lastEventBanner = { text, tone, id: generateId('bn') };
}

function getPlayingMembers(room: StoredRoom): StoredMember[] {
  return room.members.filter((m) => m.isPlaying);
}

function getActorIdForMember(room: StoredRoom, member: StoredMember): string | null {
  if (!member.isPlaying) return null;
  if (room.settings.mode === 'team') return member.team;
  return member.userId;
}

function getActorLabel(room: StoredRoom, actorId: string): string {
  if (room.settings.mode === 'team') {
    return actorId === 'red' ? room.teams.red.name : room.teams.blue.name;
  }
  return room.members.find((m) => m.userId === actorId)?.name ?? 'Spieler';
}

function getActorAvatarNames(room: StoredRoom, actorId: string): string[] {
  if (room.settings.mode === 'team') {
    return room.members.filter((m) => m.isPlaying && m.team === actorId).map((m) => m.name);
  }
  const m = room.members.find((item) => item.userId === actorId);
  return m ? [m.name] : [];
}

function getActorAvatarUrls(room: StoredRoom, actorId: string): (string | null)[] {
  if (room.settings.mode === 'team') {
    return room.members
      .filter((m) => m.isPlaying && m.team === actorId)
      .map((m) => m.avatarUrl ?? null);
  }
  const m = room.members.find((item) => item.userId === actorId);
  return m ? [m.avatarUrl ?? null] : [];
}

function getActorLives(room: StoredRoom, actorId: string): number {
  if (room.settings.mode === 'team') {
    return actorId === 'red' ? room.teams.red.lives : room.teams.blue.lives;
  }
  return room.members.find((m) => m.userId === actorId)?.lives ?? 0;
}

function isActorChallengeAvailable(room: StoredRoom, actorId: string): boolean {
  if (room.settings.mode === 'team') {
    return actorId === 'red' ? room.teams.red.challengeAvailable : room.teams.blue.challengeAvailable;
  }
  return room.members.find((m) => m.userId === actorId)?.challengeAvailable ?? false;
}

function setActorChallengeAvailable(room: StoredRoom, actorId: string, val: boolean): void {
  if (room.settings.mode === 'team') {
    if (actorId === 'red') room.teams.red.challengeAvailable = val;
    else room.teams.blue.challengeAvailable = val;
    return;
  }
  const m = room.members.find((item) => item.userId === actorId);
  if (m) m.challengeAvailable = val;
}

function adjustActorScoreAndLives(
  room: StoredRoom,
  actorId: string,
  scoreDelta: number,
  livesDelta: number
): void {
  if (room.settings.mode === 'team') {
    const team = actorId === 'red' ? room.teams.red : room.teams.blue;
    team.score += scoreDelta;
    team.lives = Math.max(0, Math.min(team.maxLives, team.lives + livesDelta));
    return;
  }
  const m = room.members.find((item) => item.userId === actorId);
  if (m) {
    m.score += scoreDelta;
    m.lives = Math.max(0, Math.min(m.maxLives, m.lives + livesDelta));
  }
}

function getAliveActorIds(room: StoredRoom): string[] {
  return room.turnOrder.filter((id) => getActorLives(room, id) > 0);
}

function getEligibleStealActorIds(room: StoredRoom, attempted: string[]): string[] {
  return getAliveActorIds(room).filter((id) => !attempted.includes(id));
}

function autoBalanceTeams(room: StoredRoom): void {
  const playing = getPlayingMembers(room);
  let redCount = 0;
  let blueCount = 0;
  playing.forEach((m) => {
    if (m.team === 'red' && redCount < MAX_TEAM_SIZE) redCount++;
    else if (m.team === 'blue' && blueCount < MAX_TEAM_SIZE) blueCount++;
    else m.team = null;
  });
  playing.forEach((m) => {
    if (!m.team) {
      if (redCount <= blueCount && redCount < MAX_TEAM_SIZE) {
        m.team = 'red';
        redCount++;
      } else {
        m.team = 'blue';
        blueCount++;
      }
    }
  });
  room.members.forEach((m) => {
    if (!m.isPlaying) m.team = null;
  });
}

function nextColorIndex(room: StoredRoom): number {
  const used = new Set(room.members.map((m) => m.colorIndex));
  for (let i = 0; i < MAX_MEMBERS; i++) {
    if (!used.has(i)) return i;
  }
  return room.members.length % MAX_MEMBERS;
}

function buildRankings(room: StoredRoom): RoomRankingEntry[] {
  if (room.settings.mode === 'team') {
    return (['red', 'blue'] as TeamId[])
      .map((id) => {
        const team = room.teams[id];
        const teamMembers = room.members.filter((m) => m.isPlaying && m.team === id);
        return {
          actorId: id,
          label: team.name,
          score: team.score,
          lives: team.lives,
          maxLives: team.maxLives,
          memberNames: teamMembers.map((m) => m.name),
          memberAvatarUrls: teamMembers.map((m) => m.avatarUrl ?? null),
          memberRoles: teamMembers.map((m) => (m.role ?? 'user') as UserRole),
          team: id,
        };
      })
      .sort((a, b) => b.score - a.score || b.lives - a.lives);
  }
  return getPlayingMembers(room)
    .map((m) => ({
      actorId: m.userId,
      label: m.name,
      score: m.score,
      lives: m.lives,
      maxLives: m.maxLives,
      memberNames: [m.name],
      memberAvatarUrls: [m.avatarUrl ?? null],
      memberRoles: [(m.role ?? 'user') as UserRole],
      colorIndex: m.colorIndex,
    }))
    .sort((a, b) => b.score - a.score || b.lives - a.lives);
}

function getNormalizedTeamCategories(
  room: StoredRoom,
  allCats: CategoryRecord[]
): Record<TeamId, string[]> {
  const validIds = new Set(allCats.map((c) => c.id));
  const raw = room.settings.teamCategoryIds;
  const redSeen = new Set<string>();
  const red: string[] = [];
  for (const id of raw?.red ?? []) {
    if (typeof id === 'string' && validIds.has(id) && !redSeen.has(id) && red.length < 3) {
      redSeen.add(id);
      red.push(id);
    }
  }
  const blueSeen = new Set<string>();
  const blue: string[] = [];
  for (const id of raw?.blue ?? []) {
    if (
      typeof id === 'string' &&
      validIds.has(id) &&
      !redSeen.has(id) &&
      !blueSeen.has(id) &&
      blue.length < 3
    ) {
      blueSeen.add(id);
      blue.push(id);
    }
  }
  return { red, blue };
}

function getStartReadiness(
  room: StoredRoom,
  allCats: CategoryRecord[]
): { allReady: boolean; reason: string | null } {
  const playing = getPlayingMembers(room);
  if (playing.length < 2) {
    return { allReady: false, reason: 'Mindestens 2 aktive Spieler werden benötigt.' };
  }
  if (room.settings.mode === 'team') {
    const redCount = playing.filter((m) => m.team === 'red').length;
    const blueCount = playing.filter((m) => m.team === 'blue').length;
    if (redCount < 1 || blueCount < 1) {
      return { allReady: false, reason: 'Jedes Team braucht mindestens 1 Spieler.' };
    }
    if (redCount > MAX_TEAM_SIZE || blueCount > MAX_TEAM_SIZE) {
      return { allReady: false, reason: 'Maximal 4 Spieler pro Team erlaubt.' };
    }
  }
  // Host never has to ready up — only other playing members must be ready
  const notReady = playing.filter((m) => m.userId !== room.hostUserId && !m.ready);
  if (notReady.length > 0) {
    return {
      allReady: false,
      reason: `Warte auf Bereit: ${notReady.map((m) => m.name).join(', ')}`,
    };
  }
  if (room.settings.mode === 'team') {
    const teamCats = getNormalizedTeamCategories(room, allCats);
    if (teamCats.red.length < 3 && teamCats.blue.length < 3) {
      return {
        allReady: false,
        reason: `${room.teams.red.name} (${teamCats.red.length}/3) und ${room.teams.blue.name} (${teamCats.blue.length}/3) müssen je 3 Kategorien wählen.`,
      };
    }
    if (teamCats.red.length < 3) {
      return {
        allReady: false,
        reason: `${room.teams.red.name} muss noch ${3 - teamCats.red.length} Kategorie${3 - teamCats.red.length === 1 ? '' : 'n'} wählen (${teamCats.red.length}/3).`,
      };
    }
    if (teamCats.blue.length < 3) {
      return {
        allReady: false,
        reason: `${room.teams.blue.name} muss noch ${3 - teamCats.blue.length} Kategorie${3 - teamCats.blue.length === 1 ? '' : 'n'} wählen (${teamCats.blue.length}/3).`,
      };
    }
  } else {
    const chosenCats = room.settings.selectedCategoryIds.filter((id) =>
      allCats.some((c) => c.id === id)
    );
    if (chosenCats.length < 1) {
      return { allReady: false, reason: 'Mindestens eine Kategorie muss gewählt sein.' };
    }
  }
  return { allReady: true, reason: null };
}

function markCellSolved(
  room: StoredRoom,
  cellKey: string,
  actorId: string | null,
  outcome: 'correct' | 'unanswered'
): void {
  const cell = room.board.find((c) => c.key === cellKey);
  if (!cell) return;
  cell.used = true;
  cell.outcome = outcome;
  cell.solvedByActorId = actorId;
  cell.solvedByLabel = actorId ? getActorLabel(room, actorId) : null;
}

function revealUnansweredAndClose(room: StoredRoom, aq: StoredActiveQuestion, nowMs: number): void {
  markCellSolved(room, aq.cellKey, null, 'unanswered');
  aq.stage = 'resolved';
  aq.lastVerdict = 'unanswered' as QuestionVerdict;
  aq.revealedAnswer = aq.sourceQuestion.answer;
  aq.deadlineMs = nowMs + RESOLVED_DISPLAY_MS;
  aq.statusMessage = `Niemand wusste es. Richtige Antwort: ${aq.sourceQuestion.answer}`;
}

function advanceAfterWrong(room: StoredRoom, aq: StoredActiveQuestion, nowMs: number): void {
  const eligible = getEligibleStealActorIds(room, aq.attemptedActorIds);
  if (eligible.length > 0) {
    aq.stage = 'buzz_open';
    aq.deadlineMs = nowMs + BUZZ_WINDOW_MS;
    aq.buzzedByActorId = null;
    aq.buzzedAtMs = null;
    aq.challengeReviewerUserId = null;
    aq.challengeReviewerName = null;
  } else {
    aq.canChallengeLastWrong = false;
    revealUnansweredAndClose(room, aq, nowMs);
  }
}

function processWrongOutcome(
  room: StoredRoom,
  aq: StoredActiveQuestion,
  submitted: string,
  byName: string,
  wasTimeout: boolean,
  nowMs: number,
  wasGiveUp = false
): void {
  const penalty = Math.floor(aq.points / 2);
  const wrongActorId = aq.actorId;
  adjustActorScoreAndLives(room, wrongActorId, -penalty, -1);
  if (!aq.attemptedActorIds.includes(wrongActorId)) {
    aq.attemptedActorIds.push(wrongActorId);
  }
  aq.lastSubmittedAnswer = submitted || null;
  aq.lastSubmittedByName = byName;
  aq.lastWasTimeout = wasTimeout;
  aq.lastWasGiveUp = wasGiveUp;
  aq.lastWasCorrect = false;
  aq.lastVerdict = wasGiveUp ? 'give_up' : wasTimeout ? 'timeout' : 'wrong';
  aq.lastWrongActorId = wrongActorId;

  if (!wasTimeout && !wasGiveUp && submitted.length > 0) {
    const existing = Array.isArray(aq.wrongAnswers) ? aq.wrongAnswers : [];
    const lower = submitted.toLowerCase();
    if (!existing.some((item) => item.toLowerCase() === lower)) {
      aq.wrongAnswers = [...existing, submitted];
    }
  }

  // Only genuine wrong answers (not timeout, not give_up) may trigger Challenge during buzz_open
  const isMultipleChoice = Array.isArray(aq.sourceQuestion.options) && aq.sourceQuestion.options.length >= 2;
  const canChallenge =
    !wasTimeout &&
    !wasGiveUp &&
    !isMultipleChoice &&
    submitted.length > 0 &&
    isActorChallengeAvailable(room, wrongActorId);
  aq.canChallengeLastWrong = canChallenge;

  if (wasGiveUp) {
    aq.statusMessage = `Keine Ahnung! -${penalty} Punkte & -1 Leben für ${aq.actorLabel}.`;
    emitBanner(room, `${aq.actorLabel} passt (-${penalty} Pkt) – Buzzer offen!`, 'error');
  } else if (wasTimeout) {
    aq.statusMessage = `Zeit abgelaufen! -${penalty} Punkte & -1 Leben für ${aq.actorLabel}.`;
    emitBanner(room, `${aq.actorLabel}: Zeit abgelaufen (-${penalty} Pkt) – Buzzer offen!`, 'error');
  } else {
    aq.statusMessage = `Falsch! -${penalty} Punkte & -1 Leben für ${aq.actorLabel}.`;
    emitBanner(room, `${aq.actorLabel} liegt falsch (-${penalty} Pkt) – Buzzer offen!`, 'error');
  }

  // Always immediately open the buzzer (or reveal if no eligible players remain)
  advanceAfterWrong(room, aq, nowMs);
}

function finishActiveQuestion(room: StoredRoom): void {
  const aq = room.activeQuestion;
  const prevOriginal = aq?.originalActorId ?? null;
  room.activeQuestion = null;

  const remainingCells = room.board.some((c) => !c.used);
  const aliveActors = getAliveActorIds(room);

  if (!remainingCells || aliveActors.length <= 1) {
    room.phase = 'gameover';
    const winner = buildRankings(room)[0];
    emitBanner(
      room,
      winner ? `Spiel vorbei! ${winner.label} gewinnt!` : 'Spiel vorbei!',
      'success'
    );
    return;
  }

  const startIdx = prevOriginal ? Math.max(0, room.turnOrder.indexOf(prevOriginal)) : room.turnIndex;
  for (let step = 1; step <= room.turnOrder.length; step++) {
    const candidateIdx = (startIdx + step) % room.turnOrder.length;
    const candidateId = room.turnOrder[candidateIdx];
    if (getActorLives(room, candidateId) > 0) {
      room.turnIndex = candidateIdx;
      if (candidateIdx <= startIdx) room.roundNumber++;
      break;
    }
  }
}

/**
 * Serverless-safe deterministic timer advancement.
 * Runs automatically on every poll and before every mutation.
 */
function advanceRoomTimers(room: StoredRoom, nowMs: number): boolean {
  let changed = false;
  // Loop up to 4 times in case deadlines chained immediately
  for (let i = 0; i < 4; i++) {
    const aq = room.activeQuestion;
    if (!aq || aq.deadlineMs === null || nowMs < aq.deadlineMs) break;

    if (aq.stage === 'answering') {
      processWrongOutcome(room, aq, '', 'Zeit abgelaufen', true, nowMs);
      changed = true;
    } else if (aq.stage === 'wrong_review' || aq.stage === 'challenge_result') {
      advanceAfterWrong(room, aq, nowMs);
      changed = true;
    } else if (aq.stage === 'buzz_open') {
      revealUnansweredAndClose(room, aq, nowMs);
      changed = true;
    } else if (aq.stage === 'resolved') {
      finishActiveQuestion(room);
      changed = true;
    } else {
      break;
    }
  }
  return changed;
}

function buildSnapshotForUser(
  room: StoredRoom,
  viewerUserId: string,
  allCats: CategoryRecord[],
  nowMs: number
): RoomSnapshot {
  const host = room.members.find((m) => m.userId === room.hostUserId);
  const turnActorId =
    room.phase === 'playing' && room.turnOrder.length > 0
      ? room.turnOrder[room.turnIndex % room.turnOrder.length]
      : null;
  const { allReady, reason } = getStartReadiness(room, allCats);

  let activeQuestion: ActiveQuestionState | null = null;
  if (room.activeQuestion) {
    const aq = room.activeQuestion;
    const includeReviewAnswers =
      aq.stage === 'challenge' &&
      (viewerUserId === aq.challengeReviewerUserId || viewerUserId === room.hostUserId);
    activeQuestion = {
      cellKey: aq.cellKey,
      categoryId: aq.categoryId,
      categoryName: aq.categoryName,
      points: aq.points,
      prompt: aq.prompt,
      ...(aq.options && aq.options.length >= 2 ? { options: aq.options } : {}),
      ...(aq.wrongAnswers && aq.wrongAnswers.length > 0 ? { wrongAnswers: [...aq.wrongAnswers] } : {}),
      ...(aq.flagCode ? { flagCode: aq.flagCode } : {}),
      ...(aq.imageUrl ? { imageUrl: aq.imageUrl } : {}),
      stage: aq.stage,
      originalActorId: aq.originalActorId,
      actorId: aq.actorId,
      actorLabel: aq.actorLabel,
      actorAvatarNames: aq.actorAvatarNames,
      actorAvatarUrls: aq.actorAvatarUrls ?? getActorAvatarUrls(room, aq.actorId),
      isSteal: aq.isSteal,
      attemptedActorIds: [...aq.attemptedActorIds],
      deadlineMs: aq.deadlineMs,
      lastSubmittedAnswer: aq.lastSubmittedAnswer,
      lastSubmittedByName: aq.lastSubmittedByName,
      lastWasTimeout: aq.lastWasTimeout,
      lastWasGiveUp: Boolean(aq.lastWasGiveUp),
      lastWasCorrect: aq.lastWasCorrect,
      lastVerdict: aq.lastVerdict ?? null,
      lastWrongActorId: aq.lastWrongActorId ?? null,
      canChallengeLastWrong: Boolean(aq.canChallengeLastWrong),
      buzzedByActorId: aq.buzzedByActorId ?? null,
      buzzedAtMs: aq.buzzedAtMs ?? null,
      revealedAnswer: aq.revealedAnswer,
      challengeReviewerUserId: aq.challengeReviewerUserId,
      challengeReviewerName: aq.challengeReviewerName,
      challengeVerdictBy: aq.challengeVerdictBy ?? null,
      acceptedAnswersForReview: includeReviewAnswers
        ? aq.sourceQuestion.acceptedAnswers
        : undefined,
      statusMessage: aq.statusMessage,
    };
  }

  return {
    code: room.code,
    version: room.version ?? 1,
    phase: room.phase,
    hostUserId: room.hostUserId,
    hostName: host?.name ?? 'Host',
    hostRole: (host?.role ?? 'user') as UserRole,
    hostAvatarUrl: host?.avatarUrl ?? null,
    settings: {
      ...room.settings,
      isPublic: room.settings.isPublic !== false,
      selectedCategoryIds: [...room.settings.selectedCategoryIds],
      teamCategoryIds: getNormalizedTeamCategories(room, allCats),
    },
    members: room.members.map(({ lastSeenMs, ...m }) => ({
      ...m,
      role: (m.role ?? 'user') as UserRole,
      avatarUrl: m.avatarUrl ?? null,
      connected: nowMs - lastSeenMs < 20000,
    })),
    bannedUsers: [...(room.bannedUsers ?? [])],
    teams: {
      red: { ...room.teams.red },
      blue: { ...room.teams.blue },
    },
    categories:
      room.boardCategories.length > 0
        ? room.boardCategories
        : allCats
            .filter((c) => room.settings.selectedCategoryIds.includes(c.id))
            .slice(0, 6)
            .map((c) => ({ id: c.id, name: c.name })),
    board: room.board.map((c) => ({ ...c })),
    turnActorId,
    turnActorLabel: turnActorId ? getActorLabel(room, turnActorId) : null,
    activeQuestion,
    roundNumber: room.roundNumber,
    rankings: buildRankings(room),
    serverTimeMs: nowMs,
    canSwitchToTeam: room.members.length >= 3,
    allReadyToStart: allReady,
    startBlockReason: reason,
    lastEventBanner: room.lastEventBanner,
  };
}

async function loadRoom(code: string): Promise<StoredRoom | null> {
  const store = getStore();
  const raw = await store.get<StoredRoom>(roomKey(code));
  return parseRoom(raw);
}

async function saveRoom(room: StoredRoom): Promise<void> {
  const store = getStore();
  room.version = (room.version ?? 0) + 1;
  await store.set(roomKey(room.code), room, { ex: ROOM_TTL_SECONDS });
}

export const gameManager = {
  async getUserActiveRoomCode(userId: string): Promise<string | null> {
    const store = getStore();
    const code = await store.get<string>(userRoomKey(userId));
    if (!code) return null;
    const room = await loadRoom(code);
    if (!room || !room.members.some((m) => m.userId === userId)) {
      await store.del(userRoomKey(userId));
      return null;
    }
    return code;
  },

  async roomExists(code: string): Promise<boolean> {
    const room = await loadRoom(code);
    return room !== null;
  },

  async createRoomForUser(user: PublicUser): Promise<string> {
    const store = getStore();
    const cats = await db.listCategories();
    const defaultCatIds = cats.slice(0, 6).map((c) => c.id);

    let code = generateRoomCode();
    for (let i = 0; i < 40; i++) {
      const exists = await store.get(roomKey(code));
      if (!exists) break;
      code = generateRoomCode();
    }

    const nowMs = Date.now();
    const room: StoredRoom = {
      code,
      version: 1,
      createdAtMs: nowMs,
      phase: 'lobby',
      hostUserId: user.id,
      settings: {
        mode: 'ffa',
        answerTimeSec: 25,
        livesPerActor: 3,
        selectedCategoryIds: defaultCatIds,
        teamCategoryIds: { red: [], blue: [] },
        hostPlays: false,
        isPublic: true,
      },
      members: [
        {
          userId: user.id,
          name: user.name,
          username: user.username,
          role: user.role,
          avatarUrl: user.avatarUrl ?? null,
          isHost: true,
          isPlaying: false,
          ready: false,
          connected: true,
          lastSeenMs: nowMs,
          team: null,
          colorIndex: 0,
          score: 0,
          lives: 3,
          maxLives: 3,
          challengeAvailable: true,
        },
      ],
      bannedUsers: [],
      teams: {
        red: createTeamState('red', 'Team Rot', 3),
        blue: createTeamState('blue', 'Team Blau', 3),
      },
      boardCategories: [],
      boardQuestions: {},
      board: [],
      turnOrder: [],
      turnIndex: 0,
      activeQuestion: null,
      roundNumber: 1,
      lastEventBanner: null,
    };

    await Promise.all([
      store.set(roomKey(code), room, { ex: ROOM_TTL_SECONDS }),
      store.set(userRoomKey(user.id), code, { ex: ROOM_TTL_SECONDS }),
      store.hset(ROOMS_INDEX_KEY, { [code]: nowMs }),
    ]);
    return code;
  },

  async listPublicRooms(): Promise<PublicRoomSummary[]> {
    const store = getStore();
    const indexRaw = await store.hgetall<Record<string, number | string>>(ROOMS_INDEX_KEY);
    if (!indexRaw) return [];

    const codes = Object.keys(indexRaw).filter((c) => /^\d{6}$/.test(c));
    if (codes.length === 0) return [];

    const nowMs = Date.now();
    const loaded = await Promise.all(
      codes.map(async (code) => ({
        code,
        indexedAt: Number(indexRaw[code]) || 0,
        room: await loadRoom(code),
      }))
    );

    const staleIndexCodes: string[] = [];
    const expiredRoomDeletes: Promise<unknown>[] = [];
    const summaries: PublicRoomSummary[] = [];

    for (const item of loaded) {
      if (!item.room || item.room.members.length === 0) {
        staleIndexCodes.push(item.code);
        continue;
      }
      const r = item.room;
      const latestMemberSeen = r.members.reduce((max, m) => Math.max(max, m.lastSeenMs || 0), 0);
      const lastActivityMs = latestMemberSeen > 0 ? latestMemberSeen : (r.createdAtMs ?? item.indexedAt);

      // Purge long-abandoned rooms automatically from Redis & index
      if (nowMs - lastActivityMs > STALE_ROOM_CLEANUP_MS) {
        staleIndexCodes.push(item.code);
        expiredRoomDeletes.push(store.del(roomKey(item.code)));
        for (const m of r.members) {
          expiredRoomDeletes.push(
            store.get<string>(userRoomKey(m.userId)).then((cur) => {
              if (cur === item.code) return store.del(userRoomKey(m.userId));
              return 0;
            })
          );
        }
        continue;
      }

      // Never display finished, private, or inactive old rooms in public listings
      if (r.settings.isPublic === false) continue;
      if (r.phase === 'gameover') continue;
      if (nowMs - lastActivityMs > PUBLIC_ROOM_INACTIVE_MS) continue;

      const host = r.members.find((m) => m.userId === r.hostUserId) ?? r.members[0];
      summaries.push({
        code: r.code,
        hostName: host?.name ?? 'Host',
        hostRole: (host?.role ?? 'user') as UserRole,
        hostAvatarUrl: host?.avatarUrl ?? null,
        mode: r.settings.mode,
        phase: r.phase,
        memberCount: r.members.length,
        maxMembers: MAX_MEMBERS,
        isPublic: true,
        canJoin: r.phase === 'lobby' && r.members.length < MAX_MEMBERS,
        createdAtMs: r.createdAtMs ?? item.indexedAt,
      });
    }

    if (staleIndexCodes.length > 0 || expiredRoomDeletes.length > 0) {
      try {
        await Promise.all([
          ...(staleIndexCodes.length > 0 ? [store.hdel(ROOMS_INDEX_KEY, ...staleIndexCodes)] : []),
          ...expiredRoomDeletes,
        ]);
      } catch {
        // Best-effort cleanup
      }
    }

    return summaries
      .sort((a, b) => {
        if (a.phase === 'lobby' && b.phase !== 'lobby') return -1;
        if (a.phase !== 'lobby' && b.phase === 'lobby') return 1;
        if (a.canJoin && !b.canJoin) return -1;
        if (!a.canJoin && b.canJoin) return 1;
        return b.createdAtMs - a.createdAtMs;
      })
      .slice(0, 40);
  },

  async listAllRoomsForAdmin(): Promise<AdminRoomSummary[]> {
    const store = getStore();
    const indexRaw = await store.hgetall<Record<string, number | string>>(ROOMS_INDEX_KEY);
    if (!indexRaw) return [];

    const codes = Object.keys(indexRaw).filter((c) => /^\d{6}$/.test(c));
    if (codes.length === 0) return [];

    const nowMs = Date.now();
    const loaded = await Promise.all(
      codes.map(async (code) => ({
        code,
        indexedAt: Number(indexRaw[code]) || 0,
        room: await loadRoom(code),
      }))
    );

    const staleCodes: string[] = [];
    const summaries: AdminRoomSummary[] = [];

    for (const item of loaded) {
      if (!item.room || item.room.members.length === 0) {
        staleCodes.push(item.code);
        continue;
      }
      const r = item.room;
      const latestMemberSeen = r.members.reduce((max, m) => Math.max(max, m.lastSeenMs || 0), 0);
      const lastActivityMs = latestMemberSeen > 0 ? latestMemberSeen : (r.createdAtMs ?? item.indexedAt);
      const connectedCount = r.members.filter((m) => nowMs - m.lastSeenMs < CONNECTED_WINDOW_MS).length;
      const host = r.members.find((m) => m.userId === r.hostUserId) ?? r.members[0];
      summaries.push({
        code: r.code,
        hostName: host?.name ?? 'Host',
        hostRole: (host?.role ?? 'user') as UserRole,
        hostAvatarUrl: host?.avatarUrl ?? null,
        mode: r.settings.mode,
        phase: r.phase,
        memberCount: r.members.length,
        maxMembers: MAX_MEMBERS,
        isPublic: r.settings.isPublic !== false,
        canJoin: r.phase === 'lobby' && r.members.length < MAX_MEMBERS,
        createdAtMs: r.createdAtMs ?? item.indexedAt,
        lastActivityMs,
        connectedCount,
      });
    }

    if (staleCodes.length > 0) {
      try {
        await store.hdel(ROOMS_INDEX_KEY, ...staleCodes);
      } catch {
        // Best-effort cleanup
      }
    }

    return summaries
      .sort((a, b) => b.lastActivityMs - a.lastActivityMs)
      .slice(0, 80);
  },

  async deleteRoom(code: string): Promise<{
    deleted: boolean;
    code: string;
    hostName?: string;
    memberCount?: number;
    phase?: RoomPhase;
  }> {
    const store = getStore();
    const doDelete = async () => {
      const room = await loadRoom(code);
      await Promise.all([
        store.del(roomKey(code)),
        store.hdel(ROOMS_INDEX_KEY, code),
      ]);
      if (!room) {
        return { deleted: false, code };
      }
      await Promise.all(
        room.members.map(async (m) => {
          const cur = await store.get<string>(userRoomKey(m.userId));
          if (cur === code) {
            await store.del(userRoomKey(m.userId));
          }
        })
      );
      const host = room.members.find((m) => m.userId === room.hostUserId) ?? room.members[0];
      return {
        deleted: true,
        code,
        hostName: host?.name ?? 'Host',
        memberCount: room.members.length,
        phase: room.phase,
      };
    };

    try {
      return await withRoomLock(code, doDelete);
    } catch (err) {
      // Allow force-cleanup even if a lock is transiently contended
      if (err instanceof Error && err.message === 'ROOM_BUSY') {
        return await doDelete();
      }
      throw err;
    }
  },

  async getRoomSnapshot(
    code: string,
    user: PublicUser,
    sinceVersion?: number
  ): Promise<{
    room?: RoomSnapshot;
    unchanged?: boolean;
    version?: number;
    serverTimeMs?: number;
    error?: string;
    status?: number;
  }> {
    const room = await loadRoom(code);
    if (!room) return { error: `Raum „${code}“ existiert nicht.`, status: 404 };

    const member = room.members.find((m) => m.userId === user.id);
    if (!member) {
      if ((room.bannedUsers ?? []).some((b) => b.userId === user.id)) {
        return { error: 'Du wurdest aus diesem Raum gesperrt.', status: 403 };
      }
      return { error: 'Du bist kein Mitglied dieses Raums oder wurdest entfernt.', status: 403 };
    }

    const nowMs = Date.now();
    let dirty = advanceRoomTimers(room, nowMs);
    if (nowMs - member.lastSeenMs > PRESENCE_STALE_MS) {
      member.lastSeenMs = nowMs;
      member.connected = true;
      dirty = true;
    }

    if (dirty) {
      if (room.phase === 'gameover' && !room.statsRecorded) {
        await recordMatchAndStatsIfNeeded(room);
      }
      await saveRoom(room);
    } else if (
      typeof sinceVersion === 'number' &&
      Number.isFinite(sinceVersion) &&
      (room.version ?? 1) === sinceVersion
    ) {
      // Fast path: room unchanged, skip category fetch & full snapshot serialization
      return {
        unchanged: true,
        version: room.version ?? 1,
        serverTimeMs: nowMs,
      };
    }

    const allCats = await db.listCategories();
    return { room: buildSnapshotForUser(room, user.id, allCats, nowMs) };
  },

  async joinRoom(code: string, user: PublicUser): Promise<{ room?: RoomSnapshot; error?: string; status?: number }> {
    try {
      return await withRoomLock(code, async () => {
        const store = getStore();
        const room = await loadRoom(code);
        if (!room) return { error: `Raum „${code}“ existiert nicht.`, status: 404 };

    if ((room.bannedUsers ?? []).some((b) => b.userId === user.id)) {
      return { error: 'Du wurdest vom Host aus diesem Raum gesperrt.', status: 403 };
    }

    const nowMs = Date.now();
    advanceRoomTimers(room, nowMs);

    const existing = room.members.find((m) => m.userId === user.id);
    if (existing) {
      existing.connected = true;
      existing.lastSeenMs = nowMs;
      existing.name = user.name;
      existing.role = user.role;
      existing.avatarUrl = user.avatarUrl ?? null;
      await saveRoom(room);
      await store.set(userRoomKey(user.id), code, { ex: ROOM_TTL_SECONDS });
      const allCats = await db.listCategories();
      return { room: buildSnapshotForUser(room, user.id, allCats, nowMs) };
    }

    if (room.phase !== 'lobby') {
      return { error: 'Dieses Spiel läuft bereits.', status: 409 };
    }
    if (room.members.length >= MAX_MEMBERS) {
      return { error: 'Dieser Raum ist bereits voll (maximal 8 Personen).', status: 409 };
    }

    const newMember: StoredMember = {
      userId: user.id,
      name: user.name,
      username: user.username,
      role: user.role,
      avatarUrl: user.avatarUrl ?? null,
      isHost: false,
      isPlaying: true,
      ready: false,
      connected: true,
      lastSeenMs: nowMs,
      team: null,
      colorIndex: nextColorIndex(room),
      score: 0,
      lives: room.settings.livesPerActor,
      maxLives: room.settings.livesPerActor,
      challengeAvailable: true,
    };

    room.members.push(newMember);
    if (room.settings.mode === 'team') {
      autoBalanceTeams(room);
    }
    emitBanner(room, `${user.name} ist beigetreten.`, 'info');
    await saveRoom(room);
    await store.set(userRoomKey(user.id), code, { ex: ROOM_TTL_SECONDS });

    const allCats = await db.listCategories();
        return { room: buildSnapshotForUser(room, user.id, allCats, nowMs) };
      });
    } catch (err) {
      if (err instanceof Error && err.message === 'ROOM_BUSY') {
        return { error: 'Der Raum verarbeitet gerade eine andere Aktion. Bitte kurz erneut versuchen.', status: 409 };
      }
      throw err;
    }
  },

  async leaveRoom(code: string, user: PublicUser): Promise<{ ok: true }> {
    const store = getStore();
    await store.del(userRoomKey(user.id));

    try {
      await withRoomLock(code, async () => {
        const room = await loadRoom(code);
        if (!room) return;

    const idx = room.members.findIndex((m) => m.userId === user.id);
        if (idx === -1) return;

        const leaving = room.members[idx];
        if (room.phase === 'lobby') {
          room.members.splice(idx, 1);
          if (room.members.length === 0) {
            await Promise.all([
              store.del(roomKey(code)),
              store.hdel(ROOMS_INDEX_KEY, code),
            ]);
            return;
          }
          if (leaving.isHost) {
            room.members[0].isHost = true;
            room.hostUserId = room.members[0].userId;
            if (!room.settings.hostPlays) {
              room.members[0].isPlaying = false;
              room.members[0].team = null;
            }
          }
          if (room.members.length < 3 && room.settings.mode === 'team') {
            room.settings.mode = 'ffa';
            room.settings.teamCategoryIds = { red: [], blue: [] };
            room.members.forEach((m) => {
              m.team = null;
            });
          }
          emitBanner(room, `${leaving.name} hat den Raum verlassen.`, 'info');
          await saveRoom(room);
        } else {
          leaving.connected = false;
          leaving.lastSeenMs = 0;
          await saveRoom(room);
        }
      });
    } catch {
      // Best effort on leave
    }
    return { ok: true };
  },

  async performAction(
    code: string,
    user: PublicUser,
    msg: Record<string, unknown>
  ): Promise<{ room?: RoomSnapshot; left?: boolean; error?: string; status?: number }> {
    const type = typeof msg.type === 'string' ? msg.type : '';

    if (type === 'room:leave') {
      await this.leaveRoom(code, user);
      return { left: true };
    }

    try {
      return await withRoomLock(code, async () => {
        const room = await loadRoom(code);
        if (!room) return { error: 'Raum wurde nicht gefunden.', status: 404 };

        const member = room.members.find((m) => m.userId === user.id);
        if (!member) return { error: 'Du bist kein Mitglied dieses Raums.', status: 403 };

    const nowMs = Date.now();
    advanceRoomTimers(room, nowMs);
    member.lastSeenMs = nowMs;
    member.connected = true;

    const allCats = await db.listCategories();

    switch (type) {
      case 'lobby:set_ready': {
        if (room.phase !== 'lobby' || !member.isPlaying || member.isHost) break;
        member.ready = Boolean(msg.ready);
        break;
      }

      case 'lobby:set_team_name': {
        if (room.phase !== 'lobby' || room.settings.mode !== 'team') break;
        const teamId = msg.team === 'red' || msg.team === 'blue' ? msg.team : null;
        if (!teamId) break;
        const isHost = room.hostUserId === user.id;
        if (!isHost && member.team !== teamId) {
          return { error: 'Nur der Host oder Teammitglieder dürfen den Teamnamen ändern.', status: 403 };
        }
        const rawName = typeof msg.name === 'string' ? msg.name.trim().slice(0, 24) : '';
        if (rawName.length < 2) {
          return { error: 'Teamname muss mindestens 2 Zeichen lang sein.', status: 400 };
        }
        room.teams[teamId].name = rawName;
        break;
      }

      case 'lobby:kick_member': {
        if (room.phase !== 'lobby') break;
        if (room.hostUserId !== user.id) {
          return { error: 'Nur der Host darf Spieler entfernen.', status: 403 };
        }
        const targetId =
          typeof msg.targetUserId === 'string'
            ? msg.targetUserId
            : typeof msg.userId === 'string'
              ? msg.userId
              : '';
        if (!targetId || targetId === user.id) {
          return { error: 'Du kannst dich nicht selbst entfernen.', status: 400 };
        }
        const targetIdx = room.members.findIndex((m) => m.userId === targetId);
        if (targetIdx === -1) {
          return { error: 'Spieler ist nicht im Raum.', status: 404 };
        }
        const [removed] = room.members.splice(targetIdx, 1);
        await getStore().del(userRoomKey(removed.userId));
        if (room.members.length < 3 && room.settings.mode === 'team') {
          room.settings.mode = 'ffa';
          room.settings.teamCategoryIds = { red: [], blue: [] };
          room.members.forEach((m) => {
            m.team = null;
          });
        }
        emitBanner(room, `${removed.name} wurde aus dem Raum entfernt.`, 'info');
        break;
      }

      case 'lobby:ban_member': {
        if (room.phase !== 'lobby') break;
        if (room.hostUserId !== user.id) {
          return { error: 'Nur der Host darf Spieler aus dem Raum sperren.', status: 403 };
        }
        const targetId =
          typeof msg.targetUserId === 'string'
            ? msg.targetUserId
            : typeof msg.userId === 'string'
              ? msg.userId
              : '';
        if (!targetId || targetId === user.id) {
          return { error: 'Du kannst dich nicht selbst sperren.', status: 400 };
        }
        const targetIdx = room.members.findIndex((m) => m.userId === targetId);
        if (targetIdx === -1) {
          return { error: 'Spieler ist nicht im Raum.', status: 404 };
        }
        const [removed] = room.members.splice(targetIdx, 1);
        room.bannedUsers = room.bannedUsers ?? [];
        if (!room.bannedUsers.some((b) => b.userId === removed.userId)) {
          room.bannedUsers.push({
            userId: removed.userId,
            name: removed.name,
            username: removed.username,
            bannedAt: new Date().toISOString(),
          });
        }
        await getStore().del(userRoomKey(removed.userId));
        if (room.members.length < 3 && room.settings.mode === 'team') {
          room.settings.mode = 'ffa';
          room.settings.teamCategoryIds = { red: [], blue: [] };
          room.members.forEach((m) => {
            m.team = null;
          });
        }
        emitBanner(room, `${removed.name} wurde aus dem Raum gesperrt.`, 'error');
        break;
      }

      case 'lobby:unban_member': {
        if (room.hostUserId !== user.id) {
          return { error: 'Nur der Host darf Sperren aufheben.', status: 403 };
        }
        const targetId =
          typeof msg.targetUserId === 'string'
            ? msg.targetUserId
            : typeof msg.userId === 'string'
              ? msg.userId
              : '';
        room.bannedUsers = (room.bannedUsers ?? []).filter((b) => b.userId !== targetId);
        emitBanner(room, 'Raumsperre wurde aufgehoben.', 'info');
        break;
      }

      case 'lobby:set_team': {
        if (room.phase !== 'lobby' || room.settings.mode !== 'team' || !member.isPlaying) break;
        const team = msg.team === 'red' || msg.team === 'blue' ? msg.team : null;
        if (!team) break;
        const targetCount = room.members.filter(
          (m) => m.isPlaying && m.team === team && m.userId !== member.userId
        ).length;
        if (targetCount >= MAX_TEAM_SIZE) {
          return { error: `In diesem Team sind bereits maximal ${MAX_TEAM_SIZE} Spieler.`, status: 409 };
        }
        member.team = team;
        member.ready = false;
        break;
      }

      case 'lobby:toggle_team_category': {
        if (room.phase !== 'lobby' || room.settings.mode !== 'team') break;
        const categoryId = typeof msg.categoryId === 'string' ? msg.categoryId : '';
        if (!allCats.some((c) => c.id === categoryId)) {
          return { error: 'Kategorie wurde nicht gefunden.', status: 404 };
        }
        const isHost = room.hostUserId === user.id;
        let targetTeam: TeamId | null = null;
        if (msg.team === 'red' || msg.team === 'blue') {
          if (!isHost && member.team !== msg.team) {
            return { error: 'Du kannst nur Kategorien für dein eigenes Team wählen.', status: 403 };
          }
          targetTeam = msg.team;
        } else if (member.team === 'red' || member.team === 'blue') {
          targetTeam = member.team;
        }
        if (!targetTeam) {
          return { error: 'Bitte wähle zuerst ein Team aus.', status: 400 };
        }
        const teamCats = getNormalizedTeamCategories(room, allCats);
        const otherTeam: TeamId = targetTeam === 'red' ? 'blue' : 'red';
        if (teamCats[otherTeam].includes(categoryId)) {
          const otherName = otherTeam === 'red' ? room.teams.red.name : room.teams.blue.name;
          return {
            error: `Diese Kategorie wurde bereits von ${otherName} gewählt.`,
            status: 409,
          };
        }
        if (teamCats[targetTeam].includes(categoryId)) {
          teamCats[targetTeam] = teamCats[targetTeam].filter((id) => id !== categoryId);
        } else {
          if (teamCats[targetTeam].length >= 3) {
            return { error: 'Jedes Team kann genau 3 Kategorien wählen.', status: 400 };
          }
          teamCats[targetTeam] = [...teamCats[targetTeam], categoryId];
        }
        room.settings.teamCategoryIds = teamCats;
        room.settings.selectedCategoryIds = [...teamCats.red, ...teamCats.blue];
        break;
      }

      case 'lobby:update_settings': {
        if (room.phase !== 'lobby') break;
        if (room.hostUserId !== user.id) {
          return { error: 'Nur der Host darf Einstellungen ändern.', status: 403 };
        }
        if (typeof msg.hostPlays === 'boolean') {
          room.settings.hostPlays = msg.hostPlays;
          const host = room.members.find((m) => m.userId === room.hostUserId);
          if (host) {
            host.isPlaying = msg.hostPlays;
            host.ready = false;
            if (!msg.hostPlays) host.team = null;
          }
          if (room.settings.mode === 'team') autoBalanceTeams(room);
        }
        if (msg.mode === 'ffa' || msg.mode === 'team') {
          if (msg.mode === 'team' && room.members.length < 3) {
            return { error: 'Team-Modus ist erst ab 3 Personen in der Lobby verfügbar.', status: 400 };
          }
          const modeChanged = room.settings.mode !== msg.mode;
          room.settings.mode = msg.mode;
          if (msg.mode === 'team') {
            autoBalanceTeams(room);
            if (modeChanged) {
              room.settings.teamCategoryIds = { red: [], blue: [] };
              room.settings.selectedCategoryIds = [];
            } else {
              room.settings.teamCategoryIds = getNormalizedTeamCategories(room, allCats);
            }
          } else {
            room.members.forEach((m) => {
              m.team = null;
            });
            room.settings.teamCategoryIds = { red: [], blue: [] };
            if (modeChanged && room.settings.selectedCategoryIds.length === 0) {
              room.settings.selectedCategoryIds = allCats.slice(0, 6).map((c) => c.id);
            }
          }
        }
        if (typeof msg.answerTimeSec === 'number' && Number.isFinite(msg.answerTimeSec)) {
          room.settings.answerTimeSec = Math.max(10, Math.min(90, Math.round(msg.answerTimeSec)));
        }
        if (typeof msg.isPublic === 'boolean') {
          room.settings.isPublic = msg.isPublic;
        }
        if (typeof msg.livesPerActor === 'number' && Number.isFinite(msg.livesPerActor)) {
          const lives = Math.max(1, Math.min(10, Math.round(msg.livesPerActor)));
          room.settings.livesPerActor = lives;
          room.members.forEach((m) => {
            m.lives = lives;
            m.maxLives = lives;
          });
          room.teams.red.lives = lives;
          room.teams.red.maxLives = lives;
          room.teams.blue.lives = lives;
          room.teams.blue.maxLives = lives;
        }
        if (Array.isArray(msg.selectedCategoryIds)) {
          const validIds = new Set(allCats.map((c) => c.id));
          const clean = msg.selectedCategoryIds
            .filter((id): id is string => typeof id === 'string' && validIds.has(id))
            .slice(0, 6);
          if (clean.length > 0) {
            room.settings.selectedCategoryIds = Array.from(new Set(clean));
          }
        }
        break;
      }

      case 'lobby:start': {
        if (room.phase !== 'lobby') break;
        if (room.hostUserId !== user.id) {
          return { error: 'Nur der Host darf das Spiel starten.', status: 403 };
        }
        const { allReady, reason } = getStartReadiness(room, allCats);
        if (!allReady) {
          return { error: reason ?? 'Noch nicht alle bereit.', status: 400 };
        }
        let chosenEntries: { cat: CategoryRecord; pickedByTeam?: TeamId }[];
        if (room.settings.mode === 'team') {
          const teamCats = getNormalizedTeamCategories(room, allCats);
          chosenEntries = [
            ...teamCats.red
              .map((id) => allCats.find((c) => c.id === id))
              .filter((c): c is CategoryRecord => Boolean(c))
              .map((cat) => ({ cat, pickedByTeam: 'red' as TeamId })),
            ...teamCats.blue
              .map((id) => allCats.find((c) => c.id === id))
              .filter((c): c is CategoryRecord => Boolean(c))
              .map((cat) => ({ cat, pickedByTeam: 'blue' as TeamId })),
          ];
          if (chosenEntries.length !== 6) {
            return { error: 'Beide Teams müssen jeweils genau 3 Kategorien wählen.', status: 400 };
          }
        } else {
          chosenEntries = room.settings.selectedCategoryIds
            .map((id) => allCats.find((c) => c.id === id))
            .filter((c): c is CategoryRecord => Boolean(c))
            .slice(0, 6)
            .map((cat) => ({ cat }));
        }
        if (chosenEntries.length === 0) {
          return { error: 'Keine Kategorien verfügbar.', status: 400 };
        }

        const [allQuestions, usageMap] = await Promise.all([
          db.listQuestions(),
          db.getQuestionUsageMap(),
        ]);
        room.boardCategories = chosenEntries.map(({ cat, pickedByTeam }) => ({
          id: cat.id,
          name: cat.name,
          ...(pickedByTeam ? { pickedByTeam } : {}),
        }));
        room.boardQuestions = {};
        room.board = [];

        const usedSet = new Set(room.usedQuestionIds ?? []);
        const lastRoundSet = new Set(room.lastRoundQuestionIds ?? []);
        const pickedGlobalIds: string[] = [];

        for (const { cat } of chosenEntries) {
          for (const pts of POINT_VALUES) {
            const pool = allQuestions.filter((q) => q.categoryId === cat.id && q.points === pts);
            const key = `${cat.id}_${pts}`;
            if (pool.length === 0) {
              room.board.push({
                key,
                categoryId: cat.id,
                points: pts,
                used: true,
                solvedByActorId: null,
                solvedByLabel: null,
                outcome: null,
              });
            } else {
              // Strict repeat protection:
              // 1. Prefer questions never played in this room (usedSet) AND not from the immediately previous round
              const unusedPool = pool.filter((q) => !usedSet.has(q.id));
              let sourcePool = unusedPool;
              if (unusedPool.length === 0) {
                // Slot exhausted: recycle only this slot's IDs while still blocking last round's exact question
                pool.forEach((q) => usedSet.delete(q.id));
                const notLastRound = pool.filter((q) => !lastRoundSet.has(q.id));
                sourcePool = notLastRound.length > 0 ? notLastRound : pool;
              }
              // 2. Global LRU rotation across all rooms & rounds (monotonic stamp)
              let minUsage = Infinity;
              for (const q of sourcePool) {
                const ts = usageMap[q.id] ?? 0;
                if (ts < minUsage) minUsage = ts;
              }
              const lruCandidates = sourcePool.filter((q) => (usageMap[q.id] ?? 0) === minUsage);
              const picked: QuestionRecord =
                lruCandidates[Math.floor(Math.random() * lruCandidates.length)];
              usedSet.add(picked.id);
              pickedGlobalIds.push(picked.id);
              usageMap[picked.id] = nowMs * 1000 + 999;

              const shuffledOptions =
                Array.isArray(picked.options) && picked.options.length >= 2
                  ? shuffleCopy(picked.options)
                  : undefined;

              room.boardQuestions[key] = {
                cellKey: key,
                categoryId: cat.id,
                categoryName: cat.name,
                points: pts,
                prompt: picked.prompt,
                answer: picked.answer,
                acceptedAnswers: picked.acceptedAnswers,
                ...(shuffledOptions ? { options: shuffledOptions } : {}),
                ...(picked.flagCode ? { flagCode: picked.flagCode } : {}),
                ...(picked.imageUrl ? { imageUrl: picked.imageUrl } : {}),
              };
              room.board.push({
                key,
                categoryId: cat.id,
                points: pts,
                used: false,
                solvedByActorId: null,
                solvedByLabel: null,
                outcome: null,
              });
            }
          }
        }
        room.usedQuestionIds = Array.from(usedSet).slice(-5000);
        room.lastRoundQuestionIds = pickedGlobalIds;
        await db.markQuestionsUsed(pickedGlobalIds, nowMs);

        const lives = room.settings.livesPerActor;
        room.members.forEach((m) => {
          m.score = 0;
          m.lives = lives;
          m.maxLives = lives;
          m.challengeAvailable = true;
        });
        room.teams.red = createTeamState('red', room.teams.red?.name || 'Team Rot', lives);
        room.teams.blue = createTeamState('blue', room.teams.blue?.name || 'Team Blau', lives);
        room.turnOrder =
          room.settings.mode === 'team'
            ? ['red', 'blue']
            : getPlayingMembers(room).map((m) => m.userId);
        room.turnIndex = 0;
        room.roundNumber = 1;
        room.activeQuestion = null;
        room.phase = 'playing';
        room.matchId = generateId('mt');
        room.statsRecorded = false;

        const firstLabel = getActorLabel(room, room.turnOrder[0]);
        emitBanner(room, `Das Spiel startet! ${firstLabel} beginnt.`, 'info');
        break;
      }

      case 'game:pick_cell': {
        if (room.phase !== 'playing') break;
        if (room.activeQuestion) {
          return { error: 'Es läuft gerade schon eine Frage.', status: 409 };
        }
        const cellKey = typeof msg.cellKey === 'string' ? msg.cellKey : '';
        const actorId = getActorIdForMember(room, member);
        const turnActorId = room.turnOrder[room.turnIndex % room.turnOrder.length];
        if (!actorId || actorId !== turnActorId) {
          return { error: 'Du bist gerade nicht an der Reihe.', status: 403 };
        }
        const cell = room.board.find((c) => c.key === cellKey);
        const q = room.boardQuestions[cellKey];
        if (!cell || cell.used || !q) {
          return { error: 'Dieses Feld ist bereits gespielt.', status: 409 };
        }

        room.activeQuestion = {
          sourceQuestion: q,
          cellKey: q.cellKey,
          categoryId: q.categoryId,
          categoryName: q.categoryName,
          points: q.points,
          prompt: q.prompt,
          ...(q.options && q.options.length >= 2 ? { options: q.options } : {}),
          wrongAnswers: [],
          ...(q.flagCode ? { flagCode: q.flagCode } : {}),
          ...(q.imageUrl ? { imageUrl: q.imageUrl } : {}),
          stage: 'answering',
          originalActorId: actorId,
          actorId,
          actorLabel: getActorLabel(room, actorId),
          actorAvatarNames: getActorAvatarNames(room, actorId),
          actorAvatarUrls: getActorAvatarUrls(room, actorId),
          isSteal: false,
          attemptedActorIds: [],
          deadlineMs: nowMs + room.settings.answerTimeSec * 1000,
          lastSubmittedAnswer: null,
          lastSubmittedByName: null,
          lastWasTimeout: false,
          lastWasGiveUp: false,
          lastWasCorrect: null,
          lastVerdict: null,
          lastWrongActorId: null,
          canChallengeLastWrong: false,
          buzzedByActorId: null,
          buzzedAtMs: null,
          revealedAnswer: null,
          challengeReviewerUserId: null,
          challengeReviewerName: null,
          challengeVerdictBy: null,
          statusMessage: null,
        };
        break;
      }

      case 'game:submit_answer': {
        if (room.phase !== 'playing' || !room.activeQuestion) break;
        const aq = room.activeQuestion;
        if (aq.stage !== 'answering') break;

        const actorId = getActorIdForMember(room, member);
        if (!actorId || actorId !== aq.actorId) {
          return { error: 'Nur die aktive Person oder das aktive Team darf antworten.', status: 403 };
        }
        const rawAnswer = typeof msg.answer === 'string' ? msg.answer.slice(0, 180) : '';
        const answer = rawAnswer.trim();
        if (!answer) {
          return { error: 'Bitte gib eine Antwort ein.', status: 400 };
        }

        const correct = isAnswerMatch(answer, aq.sourceQuestion.acceptedAnswers, aq.sourceQuestion.answer);
        if (correct) {
          adjustActorScoreAndLives(room, actorId, aq.points, 0);
          markCellSolved(room, aq.cellKey, actorId, 'correct');
          aq.stage = 'resolved';
          aq.lastSubmittedAnswer = answer;
          aq.lastSubmittedByName = member.name;
          aq.lastWasCorrect = true;
          aq.lastWasTimeout = false;
          aq.lastVerdict = 'correct';
          aq.revealedAnswer = aq.sourceQuestion.answer;
          aq.deadlineMs = nowMs + RESOLVED_DISPLAY_MS;
          aq.statusMessage = `Richtig! +${aq.points} Punkte für ${aq.actorLabel}.`;
          emitBanner(room, `${aq.actorLabel} antwortet richtig (+${aq.points})!`, 'success');
          await db.incrementUserStats(member.userId, {
            questionsCorrect: 1,
            stealsWon: aq.isSteal ? 1 : 0,
          });
        } else {
          processWrongOutcome(room, aq, answer, member.name, false, nowMs);
          await db.incrementUserStats(member.userId, { questionsWrong: 1 });
        }
        break;
      }

      case 'game:give_up': {
        if (room.phase !== 'playing' || !room.activeQuestion) break;
        const aq = room.activeQuestion;
        if (aq.stage !== 'answering') break;
        const actorId = getActorIdForMember(room, member);
        if (!actorId || actorId !== aq.actorId) {
          return { error: 'Nur die aktive Person oder das aktive Team darf passen.', status: 403 };
        }
        processWrongOutcome(room, aq, '', member.name, false, nowMs, true);
        await db.incrementUserStats(member.userId, { questionsWrong: 1 });
        break;
      }

      case 'game:skip_wrong_review': {
        if (!room.activeQuestion || room.activeQuestion.stage !== 'wrong_review') break;
        const aq = room.activeQuestion;
        const actorId = getActorIdForMember(room, member);
        if (user.id === room.hostUserId || actorId === aq.actorId) {
          advanceAfterWrong(room, aq, nowMs);
        }
        break;
      }

      case 'game:challenge': {
        if (!room.activeQuestion) break;
        const aq = room.activeQuestion;
        if (aq.stage !== 'wrong_review' && aq.stage !== 'buzz_open') {
          return { error: 'Der Challenge-Joker kann gerade nicht mehr eingesetzt werden.', status: 409 };
        }
        const actorId = getActorIdForMember(room, member);
        const eligibleChallengerId = aq.stage === 'buzz_open' ? aq.lastWrongActorId : aq.actorId;
        if (!actorId || !eligibleChallengerId || actorId !== eligibleChallengerId) {
          return { error: 'Nur die Person/das Team mit der letzten falschen Antwort darf challengen.', status: 403 };
        }
        if (aq.stage === 'buzz_open' && !aq.canChallengeLastWrong) {
          return { error: 'Für diese Antwort ist kein Challenge-Joker möglich.', status: 409 };
        }
        if (!isActorChallengeAvailable(room, actorId)) {
          return { error: 'Kein Challenge-Joker mehr verfügbar.', status: 409 };
        }

        const hostMember = room.members.find((m) => m.userId === room.hostUserId);
        const hostActorId = hostMember ? getActorIdForMember(room, hostMember) : null;
        let reviewer = hostMember && hostActorId !== actorId ? hostMember : undefined;
        if (!reviewer) {
          reviewer = room.members.find(
            (m) => m.isPlaying && getActorIdForMember(room, m) !== actorId
          );
        }
        if (!reviewer) reviewer = hostMember;

        aq.actorId = actorId;
        aq.actorLabel = getActorLabel(room, actorId);
        aq.actorAvatarNames = getActorAvatarNames(room, actorId);
        aq.actorAvatarUrls = getActorAvatarUrls(room, actorId);
        aq.canChallengeLastWrong = false;
        aq.buzzedByActorId = null;
        aq.buzzedAtMs = null;
        aq.stage = 'challenge';
        aq.deadlineMs = null;
        aq.challengeReviewerUserId = reviewer?.userId ?? room.hostUserId;
        aq.challengeReviewerName = reviewer?.name ?? 'Host';
        aq.statusMessage = `Challenge! ${aq.challengeReviewerName} prüft die Antwort manuell.`;
        emitBanner(room, `${aq.actorLabel} zieht den Challenge-Joker!`, 'info');
        break;
      }

      case 'game:resolve_challenge': {
        if (!room.activeQuestion || room.activeQuestion.stage !== 'challenge') break;
        const aq = room.activeQuestion;
        if (user.id !== aq.challengeReviewerUserId && user.id !== room.hostUserId) {
          return { error: 'Nur der prüfende Host darf diese Challenge entscheiden.', status: 403 };
        }
        const approved = Boolean(msg.approved);
        const reviewerName = member.name || aq.challengeReviewerName || 'Host';
        aq.challengeVerdictBy = reviewerName;
        if (approved) {
          const penalty = Math.floor(aq.points / 2);
          adjustActorScoreAndLives(room, aq.actorId, penalty + aq.points, 1);
          setActorChallengeAvailable(room, aq.actorId, true);
          markCellSolved(room, aq.cellKey, aq.actorId, 'correct');
          aq.stage = 'resolved';
          aq.lastWasCorrect = true;
          aq.lastVerdict = 'challenge_approved';
          aq.revealedAnswer = aq.sourceQuestion.answer;
          aq.deadlineMs = nowMs + CHALLENGE_APPROVED_MS;
          aq.statusMessage = `${reviewerName} hat dafür entschieden! +${aq.points} Punkte & Joker bleibt erhalten.`;
          emitBanner(
            room,
            `Host hat dafür entschieden! Challenge für ${aq.actorLabel} angenommen (+${aq.points}).`,
            'success'
          );
          const submitter = room.members.find((m) => m.name === aq.lastSubmittedByName);
          const targetIds = getTargetUserIdsForActor(room, aq.actorId, submitter?.userId);
          await Promise.all(
            targetIds.map((uid) =>
              db.incrementUserStats(uid, {
                challengesWon: 1,
                questionsCorrect: 1,
                questionsWrong: -1,
                stealsWon: aq.isSteal ? 1 : 0,
              })
            )
          );
        } else {
          setActorChallengeAvailable(room, aq.actorId, false);
          aq.stage = 'challenge_result';
          aq.lastWasCorrect = false;
          aq.lastVerdict = 'challenge_rejected';
          aq.deadlineMs = nowMs + CHALLENGE_REJECTED_MS;
          aq.statusMessage = `${reviewerName} hat dagegen entschieden! Der Joker von ${aq.actorLabel} ist verbraucht.`;
          emitBanner(
            room,
            `Host hat dagegen entschieden! Challenge von ${aq.actorLabel} abgelehnt.`,
            'error'
          );
          const submitter = room.members.find((m) => m.name === aq.lastSubmittedByName);
          const targetIds = getTargetUserIdsForActor(room, aq.actorId, submitter?.userId);
          await Promise.all(
            targetIds.map((uid) => db.incrementUserStats(uid, { challengesLost: 1 }))
          );
        }
        break;
      }

      case 'game:buzz': {
        if (!room.activeQuestion) {
          return { error: 'Buzzer ist gerade nicht aktiv.', status: 409 };
        }
        const aq = room.activeQuestion;
        if (aq.stage !== 'buzz_open') {
          const winnerLabel = aq.buzzedByActorId
            ? getActorLabel(room, aq.buzzedByActorId)
            : aq.stage === 'answering' && aq.isSteal
              ? aq.actorLabel
              : null;
          return {
            error: winnerLabel
              ? `Zu langsam! ${winnerLabel} hat zuerst gebuzzert.`
              : 'Buzzer ist gerade nicht aktiv.',
            status: 409,
          };
        }
        const actorId = getActorIdForMember(room, member);
        if (!actorId) {
          return { error: 'Zuschauer können nicht buzzern.', status: 403 };
        }
        if (getActorLives(room, actorId) <= 0) {
          return { error: 'Du hast keine Leben mehr.', status: 403 };
        }
        if (aq.attemptedActorIds.includes(actorId)) {
          return { error: 'Ihr habt diese Frage bereits beantwortet.', status: 409 };
        }
        if (aq.buzzedByActorId) {
          const winnerLabel = getActorLabel(room, aq.buzzedByActorId);
          return {
            error: `Zu langsam! ${winnerLabel} hat zuerst gebuzzert.`,
            status: 409,
          };
        }

        // Strict double-lock: room lock + atomic Redis NX buzz lock
        const store = getStore();
        const lockKey = buzzLockKey(room.code, aq.cellKey, aq.attemptedActorIds.length);
        const won = await store.set(lockKey, actorId, { nx: true, ex: 30 });
        if (won !== 'OK') {
          const lockOwnerId = await store.get<string>(lockKey);
          const winnerLabel = lockOwnerId ? getActorLabel(room, lockOwnerId) : null;
          return {
            error: winnerLabel
              ? `Zu langsam! ${winnerLabel} hat zuerst gebuzzert.`
              : 'Zu langsam – jemand anderes hat zuerst gebuzzert!',
            status: 409,
          };
        }

        aq.stage = 'answering';
        aq.actorId = actorId;
        aq.actorLabel = getActorLabel(room, actorId);
        aq.actorAvatarNames = getActorAvatarNames(room, actorId);
        aq.actorAvatarUrls = getActorAvatarUrls(room, actorId);
        aq.buzzedByActorId = actorId;
        aq.buzzedAtMs = nowMs;
        aq.canChallengeLastWrong = false;
        aq.isSteal = true;
        aq.lastSubmittedAnswer = null;
        aq.lastSubmittedByName = null;
        aq.lastWasCorrect = null;
        aq.lastWasTimeout = false;
        aq.lastWasGiveUp = false;
        aq.lastVerdict = null;
        aq.challengeVerdictBy = null;
        aq.deadlineMs = nowMs + room.settings.answerTimeSec * 1000;
        aq.statusMessage = `${aq.actorLabel} hat zuerst gebuzzert und darf abstauben!`;
        emitBanner(room, `${aq.actorLabel} hat zuerst gebuzzert!`, 'info');
        break;
      }

      case 'game:skip_question': {
        if (room.hostUserId !== user.id || !room.activeQuestion) break;
        revealUnansweredAndClose(room, room.activeQuestion, nowMs);
        break;
      }

      case 'game:end_now': {
        if (room.hostUserId !== user.id || room.phase !== 'playing') break;
        room.activeQuestion = null;
        room.phase = 'gameover';
        emitBanner(room, 'Host hat die Runde beendet.', 'info');
        break;
      }

      case 'game:return_lobby': {
        if (room.hostUserId !== user.id) break;
        room.activeQuestion = null;
        room.phase = 'lobby';
        room.board = [];
        room.boardCategories = [];
        room.boardQuestions = {};
        room.roundNumber = 1;
        room.members.forEach((m) => {
          m.ready = false;
          m.score = 0;
          m.lives = room.settings.livesPerActor;
          m.maxLives = room.settings.livesPerActor;
          m.challengeAvailable = true;
        });
        room.teams.red = createTeamState(
          'red',
          room.teams.red?.name || 'Team Rot',
          room.settings.livesPerActor
        );
        room.teams.blue = createTeamState(
          'blue',
          room.teams.blue?.name || 'Team Blau',
          room.settings.livesPerActor
        );
        emitBanner(room, 'Zurück in der Lobby für eine neue Runde!', 'info');
        break;
      }

      default:
        return { error: 'Unbekannte Aktion.', status: 400 };
    }

        if (room.phase === 'gameover' && !room.statsRecorded) {
          await recordMatchAndStatsIfNeeded(room);
        }
        await saveRoom(room);
        return { room: buildSnapshotForUser(room, user.id, allCats, nowMs) };
      });
    } catch (err) {
      if (err instanceof Error && err.message === 'ROOM_BUSY') {
        return { error: 'Der Raum verarbeitet gerade eine andere Aktion. Bitte kurz erneut versuchen.', status: 409 };
      }
      throw err;
    }
  },

  async syncMemberProfile(user: PublicUser): Promise<void> {
    const store = getStore();
    const code = await store.get<string>(userRoomKey(user.id));
    if (!code) return;
    try {
      await withRoomLock(code, async () => {
        const room = await loadRoom(code);
        if (!room) return;
        const member = room.members.find((m) => m.userId === user.id);
        if (!member) return;

        member.name = user.name;
        member.role = user.role;
        member.avatarUrl = user.avatarUrl ?? null;
        if (room.activeQuestion) {
          room.activeQuestion.actorLabel = getActorLabel(room, room.activeQuestion.actorId);
          room.activeQuestion.actorAvatarNames = getActorAvatarNames(room, room.activeQuestion.actorId);
          room.activeQuestion.actorAvatarUrls = getActorAvatarUrls(room, room.activeQuestion.actorId);
        }
        await saveRoom(room);
      });
    } catch {
      // Best-effort sync; next join/snapshot updates profile anyway
    }
  },

  async forceRemoveBannedUser(userId: string): Promise<void> {
    const store = getStore();
    const code = await store.get<string>(userRoomKey(userId));
    await store.del(userRoomKey(userId));
    if (!code) return;
    try {
      await withRoomLock(code, async () => {
        const room = await loadRoom(code);
        if (!room) return;
        const idx = room.members.findIndex((m) => m.userId === userId);
        if (idx === -1) return;
        const target = room.members[idx];
        if (room.phase === 'lobby') {
          room.members.splice(idx, 1);
          if (room.members.length === 0) {
            await Promise.all([
              store.del(roomKey(code)),
              store.hdel(ROOMS_INDEX_KEY, code),
            ]);
            return;
          }
          if (target.isHost) {
            room.members[0].isHost = true;
            room.hostUserId = room.members[0].userId;
          }
          if (room.members.length < 3 && room.settings.mode === 'team') {
            room.settings.mode = 'ffa';
            room.settings.teamCategoryIds = { red: [], blue: [] };
            room.members.forEach((m) => {
              m.team = null;
            });
          }
          emitBanner(room, `${target.name} wurde gesperrt und entfernt.`, 'error');
        } else {
          target.connected = false;
          target.lastSeenMs = 0;
        }
        await saveRoom(room);
      });
    } catch {
      // User's session is already invalidated regardless of lock contention
    }
  },
};
