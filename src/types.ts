export type PointValue = 100 | 200 | 300 | 500;

export const POINT_VALUES: PointValue[] = [100, 200, 300, 500];

export const AVATAR_ICON_IDS = [
  'user',
  'zap',
  'crown',
  'flame',
  'star',
  'trophy',
  'gamepad',
  'brain',
  'music',
  'rocket',
  'heart',
  'shield',
  'target',
  'coffee',
  'ghost',
  'compass',
] as const;

export type AvatarIconId = (typeof AVATAR_ICON_IDS)[number];

export interface PublicUser {
  id: string;
  name: string;
  username: string;
  isAdmin: boolean;
  avatarIcon: AvatarIconId;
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
  | 'timeout'
  | 'challenge_approved'
  | 'challenge_rejected'
  | 'unanswered';

export interface RoomSettings {
  mode: GameMode;
  answerTimeSec: number;
  livesPerActor: number;
  selectedCategoryIds: string[];
  hostPlays: boolean;
}

export interface RoomMember {
  userId: string;
  name: string;
  username: string;
  avatarIcon: AvatarIconId;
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
  stage: QuestionStage;
  originalActorId: string;   // userId in FFA, teamId ('red' | 'blue') in team mode
  actorId: string;           // currently answering/judged actorId
  actorLabel: string;
  actorAvatarNames: string[];
  actorAvatarIcons: AvatarIconId[];
  isSteal: boolean;
  attemptedActorIds: string[];
  deadlineMs: number | null; // server timestamp (ms) when current timer expires
  lastSubmittedAnswer: string | null;
  lastSubmittedByName: string | null;
  lastWasTimeout: boolean;
  lastWasCorrect: boolean | null;
  lastVerdict: QuestionVerdict | null;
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
  memberIcons: AvatarIconId[];
  team?: TeamId;
  colorIndex?: number;
}

export interface RoomSnapshot {
  code: string;
  phase: RoomPhase;
  hostUserId: string;
  hostName: string;
  hostAvatarIcon: AvatarIconId;
  settings: RoomSettings;
  members: RoomMember[];
  teams: Record<TeamId, TeamState>;
  categories: { id: string; name: string }[];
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
