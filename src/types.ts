export type PointValue = 100 | 200 | 300 | 500;

export const POINT_VALUES: PointValue[] = [100, 200, 300, 500];

export const USER_ROLES = ['founder', 'manager', 'admin', 'moderator', 'user'] as const;
export type UserRole = (typeof USER_ROLES)[number];

export const REPORT_REASONS = ['Beleidigen', 'Cheaten', 'Trolling', 'Sonstiges'] as const;
export type ReportReason = (typeof REPORT_REASONS)[number];

export type ReportStatus = 'open' | 'dismissed' | 'warned' | 'temp_ban' | 'perm_ban';

export type ReportDecision = 'dismiss' | 'warn' | 'temp_ban' | 'perm_ban';

export interface UserWarning {
  id: string;
  reason: string;
  issuedBy: string;
  issuedAt: string;
  acknowledged: boolean;
}

export interface PublicUser {
  id: string;
  name: string;
  username: string;
  role: UserRole;
  isAdmin: boolean; // true for founder, manager, admin, moderator
  avatarUrl: string | null;
  warnings: UserWarning[];
  bannedUntil: string | null;
  permanentlyBanned: boolean;
  banReason: string | null;
  createdAt: string;
}

export interface ReportRecord {
  id: string;
  reporterUserId: string;
  reporterName: string;
  reporterUsername: string;
  reportedUserId: string;
  reportedName: string;
  reportedUsername: string;
  reportedRole: UserRole;
  roomCode: string | null;
  reason: ReportReason;
  details: string;
  status: ReportStatus;
  resolutionNote: string | null;
  resolvedByName: string | null;
  resolvedByRole: UserRole | null;
  resolvedAt: string | null;
  createdAt: string;
}

export interface CategoryRecord {
  id: string;
  name: string;
  order: number;
  createdAt: string;
}

export interface QuestionRecord {
  id: string;
  categoryId: string;
  points: PointValue;
  prompt: string;
  answer: string;
  acceptedAnswers: string[];
  options?: string[]; // optional 4 choices for Multiple Choice questions
  flagCode?: string; // 2-letter ISO code rendered via local flag-icons SVGs
  imageUrl?: string; // optional https:// or /assets/ image URL
  createdAt: string;
}

export type GameMode = 'ffa' | 'team';
export type TeamId = 'red' | 'blue';
export type RoomPhase = 'lobby' | 'playing' | 'gameover';

export type QuestionStage =
  | 'answering'        // active actor is typing an answer
  | 'wrong_review'     // wrong answer / timeout shown, challenger may trigger Challenge
  | 'challenge'        // host/reviewer is manually reviewing the challenged answer
  | 'challenge_result' // clearly shows host rejected verdict before opening buzz or resolving
  | 'buzz_open'        // red BUZZ button is active for stealing
  | 'resolved';        // correct answer, approved challenge, or final reveal shown before closing

export type QuestionVerdict =
  | 'correct'
  | 'wrong'
  | 'give_up'
  | 'timeout'
  | 'challenge_approved'
  | 'challenge_rejected'
  | 'unanswered';

export interface RoomSettings {
  mode: GameMode;
  answerTimeSec: number;
  livesPerActor: number;
  selectedCategoryIds: string[];
  teamCategoryIds?: Record<TeamId, string[]>;
  hostPlays: boolean;
  isPublic?: boolean;
}

export interface PublicRoomSummary {
  code: string;
  hostName: string;
  hostRole: UserRole;
  hostAvatarUrl: string | null;
  mode: GameMode;
  phase: RoomPhase;
  memberCount: number;
  maxMembers: number;
  isPublic: boolean;
  canJoin: boolean;
  createdAtMs: number;
}

export interface AdminRoomSummary extends PublicRoomSummary {
  lastActivityMs: number;
  connectedCount: number;
}

export interface RoomMember {
  userId: string;
  name: string;
  username: string;
  role: UserRole;
  avatarUrl: string | null;
  isHost: boolean;
  isPlaying: boolean;
  ready: boolean;
  connected: boolean;
  team: TeamId | null;
  colorIndex: number; // 0..7 for FFA card border color
  score: number;
  lives: number;
  maxLives: number;
  challengeAvailable: boolean;
}

export interface RoomBannedUser {
  userId: string;
  name: string;
  username: string;
  bannedAt: string;
}

export interface TeamState {
  id: TeamId;
  name: string;
  score: number;
  lives: number;
  maxLives: number;
  challengeAvailable: boolean;
}

export interface BoardCell {
  key: string; // `${categoryId}_${points}`
  categoryId: string;
  points: PointValue;
  used: boolean;
  solvedByActorId: string | null;
  solvedByLabel: string | null;
  outcome: 'correct' | 'unanswered' | null;
}

export interface ActiveQuestionState {
  cellKey: string;
  categoryId: string;
  categoryName: string;
  points: PointValue;
  prompt: string;
  options?: string[];
  wrongAnswers?: string[];
  flagCode?: string;
  imageUrl?: string;
  stage: QuestionStage;
  originalActorId: string;   // userId in FFA, teamId ('red' | 'blue') in team mode
  actorId: string;           // currently answering/judged actorId
  actorLabel: string;
  actorAvatarNames: string[];
  actorAvatarUrls: (string | null)[];
  isSteal: boolean;
  attemptedActorIds: string[];
  deadlineMs: number | null; // server timestamp (ms) when current timer expires
  lastSubmittedAnswer: string | null;
  lastSubmittedByName: string | null;
  lastWasTimeout: boolean;
  lastWasGiveUp?: boolean;
  lastWasCorrect: boolean | null;
  lastVerdict: QuestionVerdict | null;
  lastWrongActorId?: string | null;
  canChallengeLastWrong?: boolean;
  buzzedByActorId?: string | null;
  buzzedAtMs?: number | null;
  challengeVerdictBy: string | null;
  revealedAnswer: string | null;
  challengeReviewerUserId: string | null;
  challengeReviewerName: string | null;
  acceptedAnswersForReview?: string[];
  statusMessage: string | null;
}

export interface RoomRankingEntry {
  actorId: string;
  label: string;
  score: number;
  lives: number;
  maxLives: number;
  memberNames: string[];
  memberAvatarUrls: (string | null)[];
  memberRoles: UserRole[];
  team?: TeamId;
  colorIndex?: number;
}

export interface RoomSnapshot {
  code: string;
  version?: number;
  phase: RoomPhase;
  hostUserId: string;
  hostName: string;
  hostRole: UserRole;
  hostAvatarUrl: string | null;
  settings: RoomSettings;
  members: RoomMember[];
  bannedUsers: RoomBannedUser[];
  teams: Record<TeamId, TeamState>;
  categories: { id: string; name: string; pickedByTeam?: TeamId }[];
  board: BoardCell[];
  turnActorId: string | null;
  turnActorLabel: string | null;
  activeQuestion: ActiveQuestionState | null;
  roundNumber: number;
  rankings: RoomRankingEntry[];
  serverTimeMs: number;
  canSwitchToTeam: boolean;
  allReadyToStart: boolean;
  startBlockReason: string | null;
  lastEventBanner: { text: string; tone: 'success' | 'error' | 'info'; id: string } | null;
}

export interface UserStats {
  gamesPlayed: number;
  gamesWon: number;
  totalPoints: number;
  highScore: number;
  questionsCorrect: number;
  questionsWrong: number;
  stealsWon: number;
  challengesWon: number;
  challengesLost: number;
  updatedAt: string | null;
}

export interface LeaderboardEntry {
  userId: string;
  name: string;
  username: string;
  role: UserRole;
  avatarUrl: string | null;
  gamesPlayed: number;
  gamesWon: number;
  winRate: number;
  totalPoints: number;
  highScore: number;
  questionsCorrect: number;
  questionsWrong: number;
  accuracy: number;
  stealsWon: number;
}

export interface MatchHistoryRanking {
  actorId: string;
  label: string;
  score: number;
  memberNames: string[];
  team?: TeamId;
}

export interface MatchHistoryRecord {
  id: string;
  roomCode: string;
  mode: GameMode;
  roundNumber: number;
  winnerLabel: string | null;
  winnerActorId: string | null;
  playerUserIds: string[];
  rankings: MatchHistoryRanking[];
  playedAt: string;
}

export type AuditAction =
  | 'role_change'
  | 'user_warn'
  | 'user_ban'
  | 'user_unban'
  | 'user_delete'
  | 'report_resolve'
  | 'sanction_delete'
  | 'category_delete'
  | 'room_delete'
  | 'questions_import';

export interface AuditLogEntry {
  id: string;
  action: AuditAction;
  actorUserId: string;
  actorName: string;
  actorRole: UserRole;
  targetLabel: string;
  details: string;
  createdAt: string;
}

