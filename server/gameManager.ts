import type { WebSocket } from 'ws';
import {
  POINT_VALUES,
  type ActiveQuestionState,
  type BoardCell,
  type GameMode,
  type PointValue,
  type PublicUser,
  type QuestionRecord,
  type RoomMember,
  type RoomPhase,
  type RoomRankingEntry,
  type RoomSnapshot,
  type TeamId,
  type TeamState,
} from '../src/types.ts';
import { db } from './db.ts';
import { generateId, generateRoomCode, isAnswerMatch } from './utils.ts';

const MAX_MEMBERS = 8;
const MAX_TEAM_SIZE = 4;
const WRONG_REVIEW_MS = 8500;
const BUZZ_WINDOW_MS = 12000;
const RESOLVED_DISPLAY_MS = 3200;

interface InternalQuestion {
  cellKey: string;
  categoryId: string;
  categoryName: string;
  points: PointValue;
  prompt: string;
  answer: string;
  acceptedAnswers: string[];
}

interface InternalActiveQuestion extends ActiveQuestionState {
  sourceQuestion: InternalQuestion;
  timerHandle: ReturnType<typeof setTimeout> | null;
}

interface InternalRoom {
  code: string;
  phase: RoomPhase;
  hostUserId: string;
  settings: {
    mode: GameMode;
    answerTimeSec: number;
    livesPerActor: number;
    selectedCategoryIds: string[];
    hostPlays: boolean;
  };
  members: RoomMember[];
  teams: Record<TeamId, TeamState>;
  boardCategories: { id: string; name: string }[];
  boardQuestions: Map<string, InternalQuestion>;
  board: BoardCell[];
  turnOrder: string[];
  turnIndex: number;
  activeQuestion: InternalActiveQuestion | null;
  roundNumber: number;
  lastEventBanner: { text: string; tone: 'success' | 'error' | 'info'; id: string } | null;
  cleanupTimer: ReturnType<typeof setTimeout> | null;
}

interface SocketMeta {
  ws: WebSocket;
  userId: string;
  userName: string;
  username: string;
  roomCode: string | null;
}

class GameManager {
  private rooms = new Map<string, InternalRoom>();
  private sockets = new Map<WebSocket, SocketMeta>();
  private userSockets = new Map<string, Set<WebSocket>>();

  public registerSocket(ws: WebSocket, user: PublicUser): void {
    const meta: SocketMeta = {
      ws,
      userId: user.id,
      userName: user.name,
      username: user.username,
      roomCode: null,
    };
    this.sockets.set(ws, meta);
    if (!this.userSockets.has(user.id)) {
      this.userSockets.set(user.id, new Set());
    }
    this.userSockets.get(user.id)!.add(ws);
  }

  public unregisterSocket(ws: WebSocket): void {
    const meta = this.sockets.get(ws);
    if (!meta) return;
    this.sockets.delete(ws);
    const set = this.userSockets.get(meta.userId);
    if (set) {
      set.delete(ws);
      if (set.size === 0) {
        this.userSockets.delete(meta.userId);
        // Mark user disconnected in their room (do not delete immediately so refresh reconnects cleanly)
        if (meta.roomCode) {
          const room = this.rooms.get(meta.roomCode);
          if (room) {
            const member = room.members.find((m) => m.userId === meta.userId);
            if (member) {
              member.connected = false;
              this.broadcastRoom(room);
            }
            this.scheduleEmptyRoomCleanup(room);
          }
        }
      }
    }
  }

  private scheduleEmptyRoomCleanup(room: InternalRoom): void {
    if (room.cleanupTimer) {
      clearTimeout(room.cleanupTimer);
      room.cleanupTimer = null;
    }
    const anyConnected = room.members.some((m) => m.connected);
    if (!anyConnected) {
      room.cleanupTimer = setTimeout(() => {
        if (!room.members.some((m) => m.connected)) {
          this.clearQuestionTimer(room);
          this.rooms.delete(room.code);
        }
      }, 1000 * 60 * 15); // Keep disconnected rooms for 15 min for seamless reconnect
    }
  }

  private sendJson(ws: WebSocket, payload: unknown): void {
    if (ws.readyState === 1 /* OPEN */) {
      ws.send(JSON.stringify(payload));
    }
  }

  private sendError(ws: WebSocket, message: string): void {
    this.sendJson(ws, { type: 'error', message });
  }

  private emitBanner(room: InternalRoom, text: string, tone: 'success' | 'error' | 'info'): void {
    room.lastEventBanner = { text, tone, id: generateId('bn') };
  }

  private clearQuestionTimer(room: InternalRoom): void {
    if (room.activeQuestion?.timerHandle) {
      clearTimeout(room.activeQuestion.timerHandle);
      room.activeQuestion.timerHandle = null;
    }
  }

  private defaultCategoryIds(): string[] {
    return db
      .listCategories()
      .slice(0, 6)
      .map((c) => c.id);
  }

  private createTeamState(id: TeamId, name: string, lives: number): TeamState {
    return {
      id,
      name,
      score: 0,
      lives,
      maxLives: lives,
      challengeAvailable: true,
    };
  }

  public createRoomForUser(user: PublicUser): string {
    let code = generateRoomCode();
    let tries = 0;
    while (this.rooms.has(code) && tries < 50) {
      code = generateRoomCode();
      tries++;
    }
    const room: InternalRoom = {
      code,
      phase: 'lobby',
      hostUserId: user.id,
      settings: {
        mode: 'ffa',
        answerTimeSec: 25,
        livesPerActor: 3,
        selectedCategoryIds: this.defaultCategoryIds(),
        hostPlays: false,
      },
      members: [
        {
          userId: user.id,
          name: user.name,
          username: user.username,
          isHost: true,
          isPlaying: false,
          ready: false,
          connected: true,
          team: null,
          colorIndex: 0,
          score: 0,
          lives: 3,
          maxLives: 3,
          challengeAvailable: true,
        },
      ],
      teams: {
        red: this.createTeamState('red', 'Team Rot', 3),
        blue: this.createTeamState('blue', 'Team Blau', 3),
      },
      boardCategories: [],
      boardQuestions: new Map(),
      board: [],
      turnOrder: [],
      turnIndex: 0,
      activeQuestion: null,
      roundNumber: 1,
      lastEventBanner: null,
      cleanupTimer: null,
    };
    this.rooms.set(code, room);
    return code;
  }

  public roomExists(code: string): boolean {
    return this.rooms.has(code);
  }

  public getUserActiveRoomCode(userId: string): string | null {
    for (const room of this.rooms.values()) {
      if (room.members.some((m) => m.userId === userId)) {
        return room.code;
      }
    }
    return null;
  }

  private getPlayingMembers(room: InternalRoom): RoomMember[] {
    return room.members.filter((m) => m.isPlaying);
  }

  private getActorIdForMember(room: InternalRoom, member: RoomMember): string | null {
    if (!member.isPlaying) return null;
    if (room.settings.mode === 'team') return member.team;
    return member.userId;
  }

  private getActorLabel(room: InternalRoom, actorId: string): string {
    if (room.settings.mode === 'team') {
      return actorId === 'red' ? room.teams.red.name : room.teams.blue.name;
    }
    return room.members.find((m) => m.userId === actorId)?.name ?? 'Spieler';
  }

  private getActorAvatarNames(room: InternalRoom, actorId: string): string[] {
    if (room.settings.mode === 'team') {
      return room.members
        .filter((m) => m.isPlaying && m.team === actorId)
        .map((m) => m.name);
    }
    const m = room.members.find((item) => item.userId === actorId);
    return m ? [m.name] : [];
  }

  private getActorLives(room: InternalRoom, actorId: string): number {
    if (room.settings.mode === 'team') {
      return actorId === 'red' ? room.teams.red.lives : room.teams.blue.lives;
    }
    return room.members.find((m) => m.userId === actorId)?.lives ?? 0;
  }

  private isActorChallengeAvailable(room: InternalRoom, actorId: string): boolean {
    if (room.settings.mode === 'team') {
      return actorId === 'red'
        ? room.teams.red.challengeAvailable
        : room.teams.blue.challengeAvailable;
    }
    return room.members.find((m) => m.userId === actorId)?.challengeAvailable ?? false;
  }

  private setActorChallengeAvailable(room: InternalRoom, actorId: string, val: boolean): void {
    if (room.settings.mode === 'team') {
      if (actorId === 'red') room.teams.red.challengeAvailable = val;
      else room.teams.blue.challengeAvailable = val;
      return;
    }
    const m = room.members.find((item) => item.userId === actorId);
    if (m) m.challengeAvailable = val;
  }

  private adjustActorScoreAndLives(
    room: InternalRoom,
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

  private getAliveActorIds(room: InternalRoom): string[] {
    return room.turnOrder.filter((id) => this.getActorLives(room, id) > 0);
  }

  private getEligibleStealActorIds(room: InternalRoom, attempted: string[]): string[] {
    return this.getAliveActorIds(room).filter((id) => !attempted.includes(id));
  }

  private buildRankings(room: InternalRoom): RoomRankingEntry[] {
    if (room.settings.mode === 'team') {
      return (['red', 'blue'] as TeamId[])
        .map((id) => {
          const team = room.teams[id];
          const memberNames = room.members
            .filter((m) => m.isPlaying && m.team === id)
            .map((m) => m.name);
          return {
            actorId: id,
            label: team.name,
            score: team.score,
            lives: team.lives,
            maxLives: team.maxLives,
            memberNames,
            team: id,
          };
        })
        .sort((a, b) => b.score - a.score || b.lives - a.lives);
    }
    return this.getPlayingMembers(room)
      .map((m) => ({
        actorId: m.userId,
        label: m.name,
        score: m.score,
        lives: m.lives,
        maxLives: m.maxLives,
        memberNames: [m.name],
        colorIndex: m.colorIndex,
      }))
      .sort((a, b) => b.score - a.score || b.lives - a.lives);
  }

  private getStartReadiness(room: InternalRoom): { allReady: boolean; reason: string | null } {
    const playing = this.getPlayingMembers(room);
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
    const notReady = playing.filter((m) => !m.ready);
    if (notReady.length > 0) {
      return {
        allReady: false,
        reason: `Warte auf Bereit: ${notReady.map((m) => m.name).join(', ')}`,
      };
    }
    const allCats = db.listCategories();
    const chosenCats = room.settings.selectedCategoryIds.filter((id) =>
      allCats.some((c) => c.id === id)
    );
    if (chosenCats.length < 1) {
      return { allReady: false, reason: 'Mindestens eine Kategorie muss gewählt sein.' };
    }
    return { allReady: true, reason: null };
  }

  private buildSnapshotForUser(room: InternalRoom, viewerUserId: string): RoomSnapshot {
    const host = room.members.find((m) => m.userId === room.hostUserId);
    const turnActorId =
      room.phase === 'playing' && room.turnOrder.length > 0
        ? room.turnOrder[room.turnIndex % room.turnOrder.length]
        : null;
    const { allReady, reason } = this.getStartReadiness(room);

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
        stage: aq.stage,
        originalActorId: aq.originalActorId,
        actorId: aq.actorId,
        actorLabel: aq.actorLabel,
        actorAvatarNames: aq.actorAvatarNames,
        isSteal: aq.isSteal,
        attemptedActorIds: [...aq.attemptedActorIds],
        deadlineMs: aq.deadlineMs,
        lastSubmittedAnswer: aq.lastSubmittedAnswer,
        lastSubmittedByName: aq.lastSubmittedByName,
        lastWasTimeout: aq.lastWasTimeout,
        lastWasCorrect: aq.lastWasCorrect,
        revealedAnswer: aq.revealedAnswer,
        challengeReviewerUserId: aq.challengeReviewerUserId,
        challengeReviewerName: aq.challengeReviewerName,
        acceptedAnswersForReview: includeReviewAnswers
          ? aq.sourceQuestion.acceptedAnswers
          : undefined,
        statusMessage: aq.statusMessage,
      };
    }

    return {
      code: room.code,
      phase: room.phase,
      hostUserId: room.hostUserId,
      hostName: host?.name ?? 'Host',
      settings: { ...room.settings, selectedCategoryIds: [...room.settings.selectedCategoryIds] },
      members: room.members.map((m) => ({ ...m })),
      teams: {
        red: { ...room.teams.red },
        blue: { ...room.teams.blue },
      },
      categories: room.boardCategories.length > 0
        ? room.boardCategories
        : db
            .listCategories()
            .filter((c) => room.settings.selectedCategoryIds.includes(c.id))
            .slice(0, 6)
            .map((c) => ({ id: c.id, name: c.name })),
      board: room.board.map((c) => ({ ...c })),
      turnActorId,
      turnActorLabel: turnActorId ? this.getActorLabel(room, turnActorId) : null,
      activeQuestion,
      roundNumber: room.roundNumber,
      rankings: this.buildRankings(room),
      serverTimeMs: Date.now(),
      canSwitchToTeam: room.members.length >= 3,
      allReadyToStart: allReady,
      startBlockReason: reason,
      lastEventBanner: room.lastEventBanner,
    };
  }

  private broadcastRoom(room: InternalRoom): void {
    for (const member of room.members) {
      const sockets = this.userSockets.get(member.userId);
      if (!sockets) continue;
      const snap = this.buildSnapshotForUser(room, member.userId);
      const msg = JSON.stringify({ type: 'room:state', room: snap });
      for (const ws of sockets) {
        if (ws.readyState === 1 /* OPEN */) {
          const meta = this.sockets.get(ws);
          if (meta && meta.roomCode === room.code) {
            ws.send(msg);
          }
        }
      }
    }
  }

  private autoBalanceTeams(room: InternalRoom): void {
    const playing = this.getPlayingMembers(room);
    let redCount = 0;
    let blueCount = 0;
    playing.forEach((m) => {
      if (m.team === 'red' && redCount < MAX_TEAM_SIZE) {
        redCount++;
      } else if (m.team === 'blue' && blueCount < MAX_TEAM_SIZE) {
        blueCount++;
      } else {
        m.team = null;
      }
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
    // Ensure host who isn't playing has no team
    room.members.forEach((m) => {
      if (!m.isPlaying) m.team = null;
    });
  }

  private nextColorIndex(room: InternalRoom): number {
    const used = new Set(room.members.map((m) => m.colorIndex));
    for (let i = 0; i < MAX_MEMBERS; i++) {
      if (!used.has(i)) return i;
    }
    return room.members.length % MAX_MEMBERS;
  }

  public handleMessage(ws: WebSocket, raw: string): void {
    const meta = this.sockets.get(ws);
    if (!meta) return;

    let msg: Record<string, unknown>;
    try {
      msg = JSON.parse(raw) as Record<string, unknown>;
    } catch {
      this.sendError(ws, 'Ungültige Nachricht.');
      return;
    }

    const type = typeof msg.type === 'string' ? msg.type : '';

    switch (type) {
      case 'room:join': {
        const code = typeof msg.code === 'string' ? msg.code.trim() : '';
        this.joinRoom(ws, meta, code);
        return;
      }
      case 'room:leave': {
        this.leaveRoom(meta);
        this.sendJson(ws, { type: 'room:left' });
        return;
      }
      case 'lobby:set_ready': {
        const ready = Boolean(msg.ready);
        this.setReady(ws, meta, ready);
        return;
      }
      case 'lobby:set_team': {
        const team = msg.team === 'red' || msg.team === 'blue' ? msg.team : null;
        if (team) this.setTeam(ws, meta, team);
        return;
      }
      case 'lobby:update_settings': {
        this.updateSettings(ws, meta, msg);
        return;
      }
      case 'lobby:start': {
        this.startGame(ws, meta);
        return;
      }
      case 'game:pick_cell': {
        const cellKey = typeof msg.cellKey === 'string' ? msg.cellKey : '';
        this.pickCell(ws, meta, cellKey);
        return;
      }
      case 'game:submit_answer': {
        const answer = typeof msg.answer === 'string' ? msg.answer.slice(0, 180) : '';
        this.submitAnswer(ws, meta, answer);
        return;
      }
      case 'game:challenge': {
        this.triggerChallenge(ws, meta);
        return;
      }
      case 'game:skip_wrong_review': {
        this.skipWrongReview(ws, meta);
        return;
      }
      case 'game:resolve_challenge': {
        const approved = Boolean(msg.approved);
        this.resolveChallenge(ws, meta, approved);
        return;
      }
      case 'game:buzz': {
        this.pressBuzz(ws, meta);
        return;
      }
      case 'game:skip_question': {
        this.hostSkipQuestion(ws, meta);
        return;
      }
      case 'game:return_lobby': {
        this.returnToLobby(ws, meta);
        return;
      }
      case 'game:end_now': {
        this.hostEndNow(ws, meta);
        return;
      }
      default:
        this.sendError(ws, 'Unbekannte Aktion.');
    }
  }

  private getRoomForMeta(ws: WebSocket, meta: SocketMeta): InternalRoom | null {
    if (!meta.roomCode) {
      this.sendError(ws, 'Du bist in keinem Raum.');
      return null;
    }
    const room = this.rooms.get(meta.roomCode);
    if (!room) {
      meta.roomCode = null;
      this.sendError(ws, 'Raum wurde nicht gefunden.');
      return null;
    }
    return room;
  }

  private joinRoom(ws: WebSocket, meta: SocketMeta, code: string): void {
    const room = this.rooms.get(code);
    if (!room) {
      this.sendError(ws, `Raum „${code}“ existiert nicht.`);
      return;
    }

    // Leave previous room if different
    if (meta.roomCode && meta.roomCode !== code) {
      this.leaveRoom(meta);
    }

    if (room.cleanupTimer) {
      clearTimeout(room.cleanupTimer);
      room.cleanupTimer = null;
    }

    const existing = room.members.find((m) => m.userId === meta.userId);
    if (existing) {
      existing.connected = true;
      existing.name = meta.userName;
      meta.roomCode = code;
      this.broadcastRoom(room);
      return;
    }

    if (room.phase !== 'lobby') {
      this.sendError(ws, 'Dieses Spiel läuft bereits.');
      return;
    }

    if (room.members.length >= MAX_MEMBERS) {
      this.sendError(ws, 'Dieser Raum ist bereits voll (maximal 8 Personen).');
      return;
    }

    const newMember: RoomMember = {
      userId: meta.userId,
      name: meta.userName,
      username: meta.username,
      isHost: false,
      isPlaying: true,
      ready: false,
      connected: true,
      team: null,
      colorIndex: this.nextColorIndex(room),
      score: 0,
      lives: room.settings.livesPerActor,
      maxLives: room.settings.livesPerActor,
      challengeAvailable: true,
    };

    room.members.push(newMember);
    if (room.settings.mode === 'team') {
      this.autoBalanceTeams(room);
    }
    meta.roomCode = code;
    this.emitBanner(room, `${meta.userName} ist beigetreten.`, 'info');
    this.broadcastRoom(room);
  }

  private leaveRoom(meta: SocketMeta): void {
    if (!meta.roomCode) return;
    const room = this.rooms.get(meta.roomCode);
    const oldCode = meta.roomCode;
    meta.roomCode = null;
    if (!room) return;

    const idx = room.members.findIndex((m) => m.userId === meta.userId);
    if (idx === -1) return;

    const leaving = room.members[idx];
    if (room.phase === 'lobby') {
      room.members.splice(idx, 1);
      if (room.members.length === 0) {
        this.clearQuestionTimer(room);
        this.rooms.delete(oldCode);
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
        room.members.forEach((m) => {
          m.team = null;
        });
      }
      this.emitBanner(room, `${leaving.name} hat den Raum verlassen.`, 'info');
      this.broadcastRoom(room);
    } else {
      leaving.connected = false;
      this.broadcastRoom(room);
      this.scheduleEmptyRoomCleanup(room);
    }
  }

  private setReady(ws: WebSocket, meta: SocketMeta, ready: boolean): void {
    const room = this.getRoomForMeta(ws, meta);
    if (!room || room.phase !== 'lobby') return;
    const member = room.members.find((m) => m.userId === meta.userId);
    if (!member || !member.isPlaying) return;
    member.ready = ready;
    this.broadcastRoom(room);
  }

  private setTeam(ws: WebSocket, meta: SocketMeta, team: TeamId): void {
    const room = this.getRoomForMeta(ws, meta);
    if (!room || room.phase !== 'lobby' || room.settings.mode !== 'team') return;
    const member = room.members.find((m) => m.userId === meta.userId);
    if (!member || !member.isPlaying) return;
    const targetCount = room.members.filter(
      (m) => m.isPlaying && m.team === team && m.userId !== member.userId
    ).length;
    if (targetCount >= MAX_TEAM_SIZE) {
      this.sendError(ws, `In diesem Team sind bereits maximal ${MAX_TEAM_SIZE} Spieler.`);
      return;
    }
    member.team = team;
    member.ready = false;
    this.broadcastRoom(room);
  }

  private updateSettings(ws: WebSocket, meta: SocketMeta, msg: Record<string, unknown>): void {
    const room = this.getRoomForMeta(ws, meta);
    if (!room || room.phase !== 'lobby') return;
    if (room.hostUserId !== meta.userId) {
      this.sendError(ws, 'Nur der Host darf Einstellungen ändern.');
      return;
    }

    if (typeof msg.hostPlays === 'boolean') {
      room.settings.hostPlays = msg.hostPlays;
      const host = room.members.find((m) => m.userId === room.hostUserId);
      if (host) {
        host.isPlaying = msg.hostPlays;
        host.ready = false;
        if (!msg.hostPlays) host.team = null;
      }
      if (room.settings.mode === 'team') {
        this.autoBalanceTeams(room);
      }
    }

    if (msg.mode === 'ffa' || msg.mode === 'team') {
      if (msg.mode === 'team' && room.members.length < 3) {
        this.sendError(ws, 'Team-Modus ist erst ab 3 Personen in der Lobby verfügbar.');
        return;
      }
      room.settings.mode = msg.mode;
      if (msg.mode === 'team') {
        this.autoBalanceTeams(room);
      } else {
        room.members.forEach((m) => {
          m.team = null;
        });
      }
    }

    if (typeof msg.answerTimeSec === 'number' && Number.isFinite(msg.answerTimeSec)) {
      room.settings.answerTimeSec = Math.max(10, Math.min(90, Math.round(msg.answerTimeSec)));
    }

    if (typeof msg.livesPerActor === 'number' && Number.isFinite(msg.livesPerActor)) {
      const lives = Math.max(1, Math.min(6, Math.round(msg.livesPerActor)));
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
      const allCats = new Set(db.listCategories().map((c) => c.id));
      const clean = msg.selectedCategoryIds
        .filter((id): id is string => typeof id === 'string' && allCats.has(id))
        .slice(0, 6);
      if (clean.length > 0) {
        room.settings.selectedCategoryIds = Array.from(new Set(clean));
      }
    }

    this.broadcastRoom(room);
  }

  private startGame(ws: WebSocket, meta: SocketMeta): void {
    const room = this.getRoomForMeta(ws, meta);
    if (!room || room.phase !== 'lobby') return;
    if (room.hostUserId !== meta.userId) {
      this.sendError(ws, 'Nur der Host darf das Spiel starten.');
      return;
    }

    const { allReady, reason } = this.getStartReadiness(room);
    if (!allReady) {
      this.sendError(ws, reason ?? 'Noch nicht alle bereit.');
      return;
    }

    const allCats = db.listCategories();
    const chosenCats = room.settings.selectedCategoryIds
      .map((id) => allCats.find((c) => c.id === id))
      .filter((c): c is NonNullable<typeof c> => Boolean(c))
      .slice(0, 6);

    if (chosenCats.length === 0) {
      this.sendError(ws, 'Keine Kategorien verfügbar.');
      return;
    }

    // Build board questions
    const allQuestions = db.listQuestions();
    room.boardCategories = chosenCats.map((c) => ({ id: c.id, name: c.name }));
    room.boardQuestions.clear();
    room.board = [];

    for (const cat of chosenCats) {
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
          const picked: QuestionRecord = pool[Math.floor(Math.random() * pool.length)];
          room.boardQuestions.set(key, {
            cellKey: key,
            categoryId: cat.id,
            categoryName: cat.name,
            points: pts,
            prompt: picked.prompt,
            answer: picked.answer,
            acceptedAnswers: picked.acceptedAnswers,
          });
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

    // Reset scores, lives, jokers
    const lives = room.settings.livesPerActor;
    room.members.forEach((m) => {
      m.score = 0;
      m.lives = lives;
      m.maxLives = lives;
      m.challengeAvailable = true;
    });
    room.teams.red = this.createTeamState('red', 'Team Rot', lives);
    room.teams.blue = this.createTeamState('blue', 'Team Blau', lives);

    room.turnOrder =
      room.settings.mode === 'team'
        ? ['red', 'blue']
        : this.getPlayingMembers(room).map((m) => m.userId);
    room.turnIndex = 0;
    room.roundNumber = 1;
    room.activeQuestion = null;
    room.phase = 'playing';

    const firstLabel = this.getActorLabel(room, room.turnOrder[0]);
    this.emitBanner(room, `Das Spiel startet! ${firstLabel} beginnt.`, 'info');
    this.broadcastRoom(room);
  }

  private pickCell(ws: WebSocket, meta: SocketMeta, cellKey: string): void {
    const room = this.getRoomForMeta(ws, meta);
    if (!room || room.phase !== 'playing') return;
    if (room.activeQuestion) {
      this.sendError(ws, 'Es läuft gerade schon eine Frage.');
      return;
    }

    const member = room.members.find((m) => m.userId === meta.userId);
    if (!member) return;
    const actorId = this.getActorIdForMember(room, member);
    const turnActorId = room.turnOrder[room.turnIndex % room.turnOrder.length];
    if (!actorId || actorId !== turnActorId) {
      this.sendError(ws, 'Du bist gerade nicht an der Reihe.');
      return;
    }

    const cell = room.board.find((c) => c.key === cellKey);
    const q = room.boardQuestions.get(cellKey);
    if (!cell || cell.used || !q) {
      this.sendError(ws, 'Dieses Feld ist bereits gespielt.');
      return;
    }

    const deadlineMs = Date.now() + room.settings.answerTimeSec * 1000;
    const aq: InternalActiveQuestion = {
      sourceQuestion: q,
      timerHandle: null,
      cellKey: q.cellKey,
      categoryId: q.categoryId,
      categoryName: q.categoryName,
      points: q.points,
      prompt: q.prompt,
      stage: 'answering',
      originalActorId: actorId,
      actorId,
      actorLabel: this.getActorLabel(room, actorId),
      actorAvatarNames: this.getActorAvatarNames(room, actorId),
      isSteal: false,
      attemptedActorIds: [],
      deadlineMs,
      lastSubmittedAnswer: null,
      lastSubmittedByName: null,
      lastWasTimeout: false,
      lastWasCorrect: null,
      revealedAnswer: null,
      challengeReviewerUserId: null,
      challengeReviewerName: null,
      statusMessage: null,
    };

    room.activeQuestion = aq;
    aq.timerHandle = setTimeout(() => {
      this.handleAnswerTimeout(room, cellKey, actorId);
    }, room.settings.answerTimeSec * 1000);

    this.broadcastRoom(room);
  }

  private handleAnswerTimeout(room: InternalRoom, cellKey: string, actorId: string): void {
    const aq = room.activeQuestion;
    if (!aq || aq.cellKey !== cellKey || aq.stage !== 'answering' || aq.actorId !== actorId) {
      return;
    }
    this.processWrongOutcome(room, aq, '', 'Zeit abgelaufen', true);
  }

  private submitAnswer(ws: WebSocket, meta: SocketMeta, rawAnswer: string): void {
    const room = this.getRoomForMeta(ws, meta);
    if (!room || room.phase !== 'playing' || !room.activeQuestion) return;
    const aq = room.activeQuestion;
    if (aq.stage !== 'answering') return;

    const member = room.members.find((m) => m.userId === meta.userId);
    if (!member) return;
    const actorId = this.getActorIdForMember(room, member);
    if (!actorId || actorId !== aq.actorId) {
      this.sendError(ws, 'Nur die aktive Person oder das aktive Team darf antworten.');
      return;
    }

    const answer = rawAnswer.trim();
    if (!answer) {
      this.sendError(ws, 'Bitte gib eine Antwort ein.');
      return;
    }

    this.clearQuestionTimer(room);

    const correct = isAnswerMatch(answer, aq.sourceQuestion.acceptedAnswers, aq.sourceQuestion.answer);
    if (correct) {
      this.adjustActorScoreAndLives(room, actorId, aq.points, 0);
      this.markCellSolved(room, aq.cellKey, actorId, 'correct');
      aq.stage = 'resolved';
      aq.lastSubmittedAnswer = answer;
      aq.lastSubmittedByName = member.name;
      aq.lastWasCorrect = true;
      aq.lastWasTimeout = false;
      aq.revealedAnswer = aq.sourceQuestion.answer;
      aq.deadlineMs = Date.now() + RESOLVED_DISPLAY_MS;
      aq.statusMessage = `Richtig! +${aq.points} Punkte für ${aq.actorLabel}.`;
      this.emitBanner(room, `${aq.actorLabel} antwortet richtig (+${aq.points})!`, 'success');
      this.broadcastRoom(room);

      aq.timerHandle = setTimeout(() => {
        this.finishActiveQuestion(room);
      }, RESOLVED_DISPLAY_MS);
    } else {
      this.processWrongOutcome(room, aq, answer, member.name, false);
    }
  }

  private processWrongOutcome(
    room: InternalRoom,
    aq: InternalActiveQuestion,
    submitted: string,
    byName: string,
    wasTimeout: boolean
  ): void {
    this.clearQuestionTimer(room);
    const penalty = Math.floor(aq.points / 2);
    this.adjustActorScoreAndLives(room, aq.actorId, -penalty, -1);
    if (!aq.attemptedActorIds.includes(aq.actorId)) {
      aq.attemptedActorIds.push(aq.actorId);
    }
    aq.lastSubmittedAnswer = submitted || null;
    aq.lastSubmittedByName = byName;
    aq.lastWasTimeout = wasTimeout;
    aq.lastWasCorrect = false;

    const canChallenge = !wasTimeout && submitted.length > 0 && this.isActorChallengeAvailable(room, aq.actorId);
    if (canChallenge) {
      aq.stage = 'wrong_review';
      aq.deadlineMs = Date.now() + WRONG_REVIEW_MS;
      aq.statusMessage = `Falsch! -${penalty} Punkte & -1 Leben für ${aq.actorLabel}.`;
      this.emitBanner(room, `${aq.actorLabel} liegt falsch (-${penalty} Pkt).`, 'error');
      this.broadcastRoom(room);

      aq.timerHandle = setTimeout(() => {
        if (room.activeQuestion === aq && aq.stage === 'wrong_review') {
          this.advanceAfterWrong(room, aq);
        }
      }, WRONG_REVIEW_MS);
    } else {
      aq.statusMessage = wasTimeout
        ? `Zeit abgelaufen! -${penalty} Punkte & -1 Leben für ${aq.actorLabel}.`
        : `Falsch! -${penalty} Punkte & -1 Leben für ${aq.actorLabel}.`;
      this.emitBanner(room, `${aq.actorLabel}: ${wasTimeout ? 'Zeit abgelaufen' : 'Falsch'} (-${penalty} Pkt).`, 'error');
      this.advanceAfterWrong(room, aq);
    }
  }

  private skipWrongReview(ws: WebSocket, meta: SocketMeta): void {
    const room = this.getRoomForMeta(ws, meta);
    if (!room || !room.activeQuestion || room.activeQuestion.stage !== 'wrong_review') return;
    const aq = room.activeQuestion;
    const member = room.members.find((m) => m.userId === meta.userId);
    if (!member) return;
    const actorId = this.getActorIdForMember(room, member);
    if (member.userId === room.hostUserId || actorId === aq.actorId) {
      this.advanceAfterWrong(room, aq);
    }
  }

  private triggerChallenge(ws: WebSocket, meta: SocketMeta): void {
    const room = this.getRoomForMeta(ws, meta);
    if (!room || !room.activeQuestion) return;
    const aq = room.activeQuestion;
    if (aq.stage !== 'wrong_review') return;

    const member = room.members.find((m) => m.userId === meta.userId);
    if (!member) return;
    const actorId = this.getActorIdForMember(room, member);
    if (!actorId || actorId !== aq.actorId) {
      this.sendError(ws, 'Nur die Person/das Team mit der falschen Antwort darf challengen.');
      return;
    }
    if (!this.isActorChallengeAvailable(room, actorId)) {
      this.sendError(ws, 'Kein Challenge-Joker mehr verfügbar.');
      return;
    }

    this.clearQuestionTimer(room);

    // Choose reviewer: Host if host isn't part of the challenging actor; otherwise first opposing playing member
    const hostMember = room.members.find((m) => m.userId === room.hostUserId);
    const hostActorId = hostMember ? this.getActorIdForMember(room, hostMember) : null;
    let reviewer = hostMember && hostActorId !== actorId ? hostMember : undefined;
    if (!reviewer) {
      reviewer = room.members.find(
        (m) => m.isPlaying && this.getActorIdForMember(room, m) !== actorId
      );
    }
    if (!reviewer) {
      reviewer = hostMember;
    }

    aq.stage = 'challenge';
    aq.deadlineMs = null;
    aq.challengeReviewerUserId = reviewer?.userId ?? room.hostUserId;
    aq.challengeReviewerName = reviewer?.name ?? 'Host';
    aq.statusMessage = `Challenge! ${aq.challengeReviewerName} prüft die Antwort manuell.`;
    this.emitBanner(room, `${aq.actorLabel} zieht den Challenge-Joker!`, 'info');
    this.broadcastRoom(room);
  }

  private resolveChallenge(ws: WebSocket, meta: SocketMeta, approved: boolean): void {
    const room = this.getRoomForMeta(ws, meta);
    if (!room || !room.activeQuestion) return;
    const aq = room.activeQuestion;
    if (aq.stage !== 'challenge') return;

    if (meta.userId !== aq.challengeReviewerUserId && meta.userId !== room.hostUserId) {
      this.sendError(ws, 'Nur der prüfende Host darf diese Challenge entscheiden.');
      return;
    }

    this.clearQuestionTimer(room);

    if (approved) {
      // Refund penalty + life, grant full points, keep challenge joker!
      const penalty = Math.floor(aq.points / 2);
      this.adjustActorScoreAndLives(room, aq.actorId, penalty + aq.points, 1);
      this.setActorChallengeAvailable(room, aq.actorId, true);
      this.markCellSolved(room, aq.cellKey, aq.actorId, 'correct');
      aq.stage = 'resolved';
      aq.lastWasCorrect = true;
      aq.revealedAnswer = aq.sourceQuestion.answer;
      aq.deadlineMs = Date.now() + RESOLVED_DISPLAY_MS;
      aq.statusMessage = `Challenge angenommen! +${aq.points} Punkte & Joker bleibt erhalten.`;
      this.emitBanner(room, `Challenge für ${aq.actorLabel} angenommen!`, 'success');
      this.broadcastRoom(room);

      aq.timerHandle = setTimeout(() => {
        this.finishActiveQuestion(room);
      }, RESOLVED_DISPLAY_MS);
    } else {
      // Joker is lost!
      this.setActorChallengeAvailable(room, aq.actorId, false);
      aq.statusMessage = `Challenge abgelehnt! Der Joker von ${aq.actorLabel} ist verbraucht.`;
      this.emitBanner(room, `Challenge abgelehnt – Joker weg.`, 'error');
      this.advanceAfterWrong(room, aq);
    }
  }

  private advanceAfterWrong(room: InternalRoom, aq: InternalActiveQuestion): void {
    this.clearQuestionTimer(room);
    const eligible = this.getEligibleStealActorIds(room, aq.attemptedActorIds);
    if (eligible.length > 0) {
      aq.stage = 'buzz_open';
      aq.deadlineMs = Date.now() + BUZZ_WINDOW_MS;
      aq.challengeReviewerUserId = null;
      aq.challengeReviewerName = null;
      this.broadcastRoom(room);

      aq.timerHandle = setTimeout(() => {
        if (room.activeQuestion === aq && aq.stage === 'buzz_open') {
          this.revealUnansweredAndClose(room, aq);
        }
      }, BUZZ_WINDOW_MS);
    } else {
      this.revealUnansweredAndClose(room, aq);
    }
  }

  private revealUnansweredAndClose(room: InternalRoom, aq: InternalActiveQuestion): void {
    this.clearQuestionTimer(room);
    this.markCellSolved(room, aq.cellKey, null, 'unanswered');
    aq.stage = 'resolved';
    aq.revealedAnswer = aq.sourceQuestion.answer;
    aq.deadlineMs = Date.now() + RESOLVED_DISPLAY_MS;
    aq.statusMessage = `Niemand wusste es. Richtige Antwort: ${aq.sourceQuestion.answer}`;
    this.broadcastRoom(room);

    aq.timerHandle = setTimeout(() => {
      this.finishActiveQuestion(room);
    }, RESOLVED_DISPLAY_MS);
  }

  private pressBuzz(ws: WebSocket, meta: SocketMeta): void {
    const room = this.getRoomForMeta(ws, meta);
    if (!room || !room.activeQuestion) return;
    const aq = room.activeQuestion;
    if (aq.stage !== 'buzz_open') return;

    const member = room.members.find((m) => m.userId === meta.userId);
    if (!member) return;
    const actorId = this.getActorIdForMember(room, member);
    if (!actorId) {
      this.sendError(ws, 'Zuschauer können nicht buzzern.');
      return;
    }
    if (this.getActorLives(room, actorId) <= 0) {
      this.sendError(ws, 'Du hast keine Leben mehr.');
      return;
    }
    if (aq.attemptedActorIds.includes(actorId)) {
      this.sendError(ws, 'Ihr habt diese Frage bereits beantwortet.');
      return;
    }

    // Atomic first-buzz wins
    this.clearQuestionTimer(room);
    aq.stage = 'answering';
    aq.actorId = actorId;
    aq.actorLabel = this.getActorLabel(room, actorId);
    aq.actorAvatarNames = this.getActorAvatarNames(room, actorId);
    aq.isSteal = true;
    aq.lastSubmittedAnswer = null;
    aq.lastSubmittedByName = null;
    aq.lastWasCorrect = null;
    aq.lastWasTimeout = false;
    aq.deadlineMs = Date.now() + room.settings.answerTimeSec * 1000;
    aq.statusMessage = `${aq.actorLabel} hat gebuzzert und darf abstauben!`;
    this.emitBanner(room, `${aq.actorLabel} hat gebuzzert!`, 'info');
    this.broadcastRoom(room);

    aq.timerHandle = setTimeout(() => {
      this.handleAnswerTimeout(room, aq.cellKey, actorId);
    }, room.settings.answerTimeSec * 1000);
  }

  private markCellSolved(
    room: InternalRoom,
    cellKey: string,
    actorId: string | null,
    outcome: 'correct' | 'unanswered'
  ): void {
    const cell = room.board.find((c) => c.key === cellKey);
    if (!cell) return;
    cell.used = true;
    cell.outcome = outcome;
    cell.solvedByActorId = actorId;
    cell.solvedByLabel = actorId ? this.getActorLabel(room, actorId) : null;
  }

  private finishActiveQuestion(room: InternalRoom): void {
    this.clearQuestionTimer(room);
    const aq = room.activeQuestion;
    const prevOriginal = aq?.originalActorId ?? null;
    room.activeQuestion = null;

    const remainingCells = room.board.some((c) => !c.used);
    const aliveActors = this.getAliveActorIds(room);

    if (!remainingCells || aliveActors.length <= 1) {
      room.phase = 'gameover';
      const winner = this.buildRankings(room)[0];
      this.emitBanner(
        room,
        winner ? `Spiel vorbei! ${winner.label} gewinnt!` : 'Spiel vorbei!',
        'success'
      );
      this.broadcastRoom(room);
      return;
    }

    // Advance turn to the next alive actor after prevOriginal
    const startIdx = prevOriginal ? Math.max(0, room.turnOrder.indexOf(prevOriginal)) : room.turnIndex;
    for (let step = 1; step <= room.turnOrder.length; step++) {
      const candidateIdx = (startIdx + step) % room.turnOrder.length;
      const candidateId = room.turnOrder[candidateIdx];
      if (this.getActorLives(room, candidateId) > 0) {
        room.turnIndex = candidateIdx;
        if (candidateIdx <= startIdx) room.roundNumber++;
        break;
      }
    }
    this.broadcastRoom(room);
  }

  private hostSkipQuestion(ws: WebSocket, meta: SocketMeta): void {
    const room = this.getRoomForMeta(ws, meta);
    if (!room || room.hostUserId !== meta.userId || !room.activeQuestion) return;
    this.revealUnansweredAndClose(room, room.activeQuestion);
  }

  private hostEndNow(ws: WebSocket, meta: SocketMeta): void {
    const room = this.getRoomForMeta(ws, meta);
    if (!room || room.hostUserId !== meta.userId || room.phase !== 'playing') return;
    this.clearQuestionTimer(room);
    room.activeQuestion = null;
    room.phase = 'gameover';
    this.emitBanner(room, 'Host hat die Runde beendet.', 'info');
    this.broadcastRoom(room);
  }

  private returnToLobby(ws: WebSocket, meta: SocketMeta): void {
    const room = this.getRoomForMeta(ws, meta);
    if (!room || room.hostUserId !== meta.userId) return;
    this.clearQuestionTimer(room);
    room.activeQuestion = null;
    room.phase = 'lobby';
    room.board = [];
    room.boardCategories = [];
    room.boardQuestions.clear();
    room.roundNumber = 1;
    room.members.forEach((m) => {
      m.ready = false;
      m.score = 0;
      m.lives = room.settings.livesPerActor;
      m.maxLives = room.settings.livesPerActor;
      m.challengeAvailable = true;
    });
    room.teams.red = this.createTeamState('red', 'Team Rot', room.settings.livesPerActor);
    room.teams.blue = this.createTeamState('blue', 'Team Blau', room.settings.livesPerActor);
    this.emitBanner(room, 'Zurück in der Lobby für eine neue Runde!', 'info');
    this.broadcastRoom(room);
  }
}

export const gameManager = new GameManager();
