import { useCallback, useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  AlertTriangle,
  Ban,
  CheckCircle2,
  ClipboardList,
  Download,
  Flag,
  FolderPlus,
  Globe2,
  ImagePlus,
  Pencil,
  Plus,
  RefreshCw,
  Shield,
  ShieldCheck,
  Trash2,
  Upload,
  User,
  Users,
  X,
} from 'lucide-react';
import {
  POINT_VALUES,
  type AdminRoomSummary,
  type AuditAction,
  type AuditLogEntry,
  type CategoryRecord,
  type PointValue,
  type PublicUser,
  type QuestionRecord,
  type ReportDecision,
  type ReportRecord,
  type UserRole,
} from '../types';
import { apiFetch } from '../lib/api';
import {
  canAssignRoles,
  canDeleteSanctions,
  canManageAccounts,
  canManageContent,
  canManageRooms,
  canModerateTarget,
  canViewModeration,
  getAssignableRoles,
  ROLE_LABELS,
} from '../lib/roles';
import { PlayerAvatar, RoleBadgeIcon, RolePill } from '../lib/avatars';
import { ConfirmModal } from './ConfirmModal';

interface SettingsModalProps {
  user: PublicUser;
  openReportCount?: number;
  onOpenReportCountChange?: (count: number) => void;
  onClose: () => void;
  onUserUpdated: (user: PublicUser) => void;
}

const MAX_AVATAR_BYTES = 1_500_000;
const ALLOWED_AVATAR_TYPES = ['image/png', 'image/jpeg', 'image/webp', 'image/gif'];

const BAN_DURATIONS = [
  { hours: 1, label: '1 Std.' },
  { hours: 24, label: '24 Std.' },
  { hours: 72, label: '3 Tage' },
  { hours: 168, label: '7 Tage' },
  { hours: 720, label: '30 Tage' },
];

const REPORT_STATUS_META: Record<ReportRecord['status'], { label: string; cls: string }> = {
  open: { label: 'Offen', cls: 'bg-amber-950/80 border-amber-400/70 text-amber-200' },
  dismissed: { label: 'In Ordnung', cls: 'bg-slate-900 border-slate-600 text-slate-300' },
  warned: { label: 'Verwarnt', cls: 'bg-orange-950/80 border-orange-400/70 text-orange-200' },
  temp_ban: { label: 'Temp. Sperre', cls: 'bg-rose-950/80 border-rose-400/70 text-rose-200' },
  perm_ban: { label: 'Perm. Sperre', cls: 'bg-red-950 border-red-400 text-red-100' },
};

const AUDIT_ACTION_LABELS: Record<AuditAction, string> = {
  role_change: 'Rollenänderung',
  user_warn: 'Verwarnung',
  user_ban: 'Sperre',
  user_unban: 'Entsperrung',
  user_delete: 'Account gelöscht',
  report_resolve: 'Meldung bearbeitet',
  sanction_delete: 'Sanktion gelöscht',
  category_delete: 'Kategorie gelöscht',
  room_delete: 'Raum beendet',
  questions_import: 'Fragen importiert',
};

function isUserCurrentlyBanned(u: PublicUser): boolean {
  if (u.permanentlyBanned) return true;
  if (!u.bannedUntil) return false;
  return new Date(u.bannedUntil).getTime() > Date.now();
}

function formatDateTime(iso: string): string {
  try {
    return new Date(iso).toLocaleString('de-DE', {
      day: '2-digit',
      month: '2-digit',
      year: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return iso;
  }
}

export function SettingsModal({
  user,
  openReportCount = 0,
  onOpenReportCountChange,
  onClose,
  onUserUpdated,
}: SettingsModalProps) {
  const canModerate = canViewModeration(user.role);
  const canAccounts = canManageAccounts(user.role);
  const canContent = canManageContent(user.role);
  const canRooms = canManageRooms(user.role);
  const canRoles = canAssignRoles(user.role);
  const canDeleteSanc = canDeleteSanctions(user.role);
  const assignableRoles = getAssignableRoles(user.role);

  const [tab, setTab] = useState<'profile' | 'admin'>('profile');
  const [adminSub, setAdminSub] = useState<'reports' | 'rooms' | 'questions' | 'categories' | 'accounts' | 'audit'>(
    !canContent || openReportCount > 0 ? 'reports' : 'questions'
  );
  const [adminRooms, setAdminRooms] = useState<AdminRoomSummary[]>([]);
  const [roomsLoading, setRoomsLoading] = useState(false);
  const [deletingRoomCode, setDeletingRoomCode] = useState<string | null>(null);
  const [auditLogs, setAuditLogs] = useState<AuditLogEntry[]>([]);
  const [auditLoading, setAuditLoading] = useState(false);
  const [importingQuestions, setImportingQuestions] = useState(false);
  const [exportingQuestions, setExportingQuestions] = useState(false);
  const importFileInputRef = useRef<HTMLInputElement>(null);

  // Profile form state
  const [profileName, setProfileName] = useState(user.name);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [profileMsg, setProfileMsg] = useState<{ text: string; tone: 'ok' | 'err' } | null>(null);
  const [savingProfile, setSavingProfile] = useState(false);
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Moderation & Admin data
  const [users, setUsers] = useState<PublicUser[]>([]);
  const [categories, setCategories] = useState<CategoryRecord[]>([]);
  const [questions, setQuestions] = useState<QuestionRecord[]>([]);
  const [reports, setReports] = useState<ReportRecord[]>([]);
  const [reportFilter, setReportFilter] = useState<'open' | 'all'>('open');
  const [reportNotes, setReportNotes] = useState<Record<string, string>>({});
  const [reportDurations, setReportDurations] = useState<Record<string, number>>({});
  const [resolvingReportId, setResolvingReportId] = useState<string | null>(null);
  const [adminError, setAdminError] = useState<string | null>(null);
  const [adminNotice, setAdminNotice] = useState<string | null>(null);

  // Category CRUD
  const [newCategoryName, setNewCategoryName] = useState('');
  const [editingCatId, setEditingCatId] = useState<string | null>(null);
  const [editingCatName, setEditingCatName] = useState('');

  // Question CRUD
  const [filterCatId, setFilterCatId] = useState<string>('all');
  const [qEditId, setQEditId] = useState<string | null>(null);
  const [qCatId, setQCatId] = useState<string>('');
  const [qPoints, setQPoints] = useState<PointValue>(100);
  const [qPrompt, setQPrompt] = useState('');
  const [qAnswer, setQAnswer] = useState('');
  const [qAccepted, setQAccepted] = useState('');
  const [qOptions, setQOptions] = useState('');
  const [qFlagCode, setQFlagCode] = useState('');
  const [qImageUrl, setQImageUrl] = useState('');

  // Account management actions
  const [resetUserId, setResetUserId] = useState<string | null>(null);
  const [resetPasswordVal, setResetPasswordVal] = useState('');
  const [sanctionUserId, setSanctionUserId] = useState<string | null>(null);
  const [sanctionReason, setSanctionReason] = useState('');
  const [sanctionHours, setSanctionHours] = useState<number>(24);
  const [pendingConfirm, setPendingConfirm] = useState<{
    title: string;
    description: string;
    confirmLabel: string;
    onConfirm: () => void;
  } | null>(null);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !pendingConfirm) {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose, pendingConfirm]);

  const loadAdminOverview = useCallback(async () => {
    if (!canModerate) return;
    setAdminError(null);
    const res = await apiFetch<{
      users: PublicUser[];
      categories: CategoryRecord[];
      questions: QuestionRecord[];
      reports: ReportRecord[];
      openReportCount: number;
    }>('/api/admin/overview');
    if (!res.ok) {
      setAdminError(res.error);
      return;
    }
    setUsers(res.data.users);
    setCategories(res.data.categories);
    setQuestions(res.data.questions);
    setReports(res.data.reports);
    onOpenReportCountChange?.(res.data.openReportCount);
    setQCatId((prev) => prev || res.data.categories[0]?.id || '');
  }, [canModerate, onOpenReportCountChange]);

  const loadAuditLogs = useCallback(async () => {
    if (!canModerate) return;
    setAuditLoading(true);
    const res = await apiFetch<{ logs: AuditLogEntry[] }>('/api/admin/audit');
    setAuditLoading(false);
    if (res.ok) {
      setAuditLogs(res.data.logs);
    } else {
      setAdminError(res.error);
    }
  }, [canModerate]);

  const loadAdminRooms = useCallback(async () => {
    if (!canRooms) return;
    setRoomsLoading(true);
    const res = await apiFetch<{ rooms: AdminRoomSummary[] }>('/api/admin/rooms');
    setRoomsLoading(false);
    if (res.ok) {
      setAdminRooms(res.data.rooms);
    } else {
      setAdminError(res.error);
    }
  }, [canRooms]);

  const handleDeleteAdminRoom = useCallback(async (code: string) => {
    setDeletingRoomCode(code);
    setAdminError(null);
    setAdminNotice(null);
    const res = await apiFetch<{ ok: boolean; code: string; deleted: boolean }>(
      `/api/admin/rooms/${code}`,
      { method: 'DELETE' }
    );
    setDeletingRoomCode(null);
    if (!res.ok) {
      setAdminError(res.error);
      return;
    }
    setAdminRooms((prev) => prev.filter((r) => r.code !== code));
    setAdminNotice(`Raum ${code} wurde beendet und gelöscht.`);
  }, []);

  useEffect(() => {
    if (tab === 'admin' && canModerate) {
      void loadAdminOverview();
      if (canRooms) {
        void loadAdminRooms();
      }
    }
  }, [tab, canModerate, canRooms, loadAdminOverview, loadAdminRooms]);

  useEffect(() => {
    if (tab === 'admin' && adminSub === 'rooms' && canRooms) {
      void loadAdminRooms();
    }
  }, [tab, adminSub, canRooms, loadAdminRooms]);

  useEffect(() => {
    if (tab === 'admin' && adminSub === 'audit' && canModerate) {
      void loadAuditLogs();
    }
  }, [tab, adminSub, canModerate, loadAuditLogs]);

  async function handleExportQuestions() {
    setAdminError(null);
    setAdminNotice(null);
    setExportingQuestions(true);
    const res = await apiFetch<{ categories: unknown[]; questions: unknown[] }>(
      '/api/admin/export-questions'
    );
    setExportingQuestions(false);
    if (!res.ok) {
      setAdminError(res.error);
      return;
    }
    const blob = new Blob([JSON.stringify(res.data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `quizduell-fragebank-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
    setAdminNotice(`${res.data.questions.length} Fragen exportiert.`);
  }

  async function handleImportQuestionsFile(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setAdminError(null);
    setAdminNotice(null);
    if (file.size > 1_000_000) {
      setAdminError('Die JSON-Datei ist zu groß (maximal 1 MB).');
      return;
    }
    let parsed: unknown;
    try {
      parsed = JSON.parse(await file.text());
    } catch {
      setAdminError('Die ausgewählte Datei enthält kein gültiges JSON.');
      return;
    }
    setImportingQuestions(true);
    const res = await apiFetch<{
      importedCategories: number;
      importedQuestions: number;
      skipped: number;
    }>('/api/admin/import-questions', {
      method: 'POST',
      body: JSON.stringify(parsed),
    });
    setImportingQuestions(false);
    if (!res.ok) {
      setAdminError(res.error);
      return;
    }
    setAdminNotice(
      `Import fertig: ${res.data.importedQuestions} Fragen, ${res.data.importedCategories} neue Kategorien (${res.data.skipped} übersprungen).`
    );
    await loadAdminOverview();
  }

  async function handleAvatarSelected(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setProfileMsg(null);
    if (!ALLOWED_AVATAR_TYPES.includes(file.type)) {
      setProfileMsg({
        text: 'Bitte wähle ein PNG-, JPG-, WebP- oder GIF-Bild aus.',
        tone: 'err',
      });
      return;
    }
    if (file.size > MAX_AVATAR_BYTES) {
      setProfileMsg({
        text: 'Die Datei ist zu groß (maximal 1,5 MB).',
        tone: 'err',
      });
      return;
    }

    setUploadingAvatar(true);
    const dataUrl = await new Promise<string | null>((resolve) => {
      const reader = new FileReader();
      reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : null);
      reader.onerror = () => resolve(null);
      reader.readAsDataURL(file);
    });

    if (!dataUrl) {
      setUploadingAvatar(false);
      setProfileMsg({ text: 'Datei konnte nicht gelesen werden.', tone: 'err' });
      return;
    }

    const res = await apiFetch<{ user: PublicUser }>('/api/account/avatar', {
      method: 'POST',
      body: JSON.stringify({ dataUrl }),
    });
    setUploadingAvatar(false);
    if (!res.ok) {
      setProfileMsg({ text: res.error, tone: 'err' });
      return;
    }
    onUserUpdated(res.data.user);
    setProfileMsg({ text: 'Profilbild gespeichert.', tone: 'ok' });
  }

  async function handleRemoveAvatar() {
    setProfileMsg(null);
    setUploadingAvatar(true);
    const res = await apiFetch<{ user: PublicUser }>('/api/account/avatar', {
      method: 'DELETE',
    });
    setUploadingAvatar(false);
    if (!res.ok) {
      setProfileMsg({ text: res.error, tone: 'err' });
      return;
    }
    onUserUpdated(res.data.user);
    setProfileMsg({ text: 'Profilbild entfernt.', tone: 'ok' });
  }

  async function handleSaveProfile(e: FormEvent) {
    e.preventDefault();
    setProfileMsg(null);
    setSavingProfile(true);
    const payload: Record<string, string> = {
      name: profileName,
    };
    if (newPassword) {
      payload.currentPassword = currentPassword;
      payload.newPassword = newPassword;
    }
    const res = await apiFetch<{ user: PublicUser }>('/api/account/profile', {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
    setSavingProfile(false);
    if (!res.ok) {
      setProfileMsg({ text: res.error, tone: 'err' });
      return;
    }
    onUserUpdated(res.data.user);
    setCurrentPassword('');
    setNewPassword('');
    setProfileMsg({ text: 'Einstellungen gespeichert.', tone: 'ok' });
  }

  async function handleResolveReport(reportId: string, decision: ReportDecision) {
    setAdminError(null);
    setAdminNotice(null);
    setResolvingReportId(reportId);
    const res = await apiFetch<{ report: ReportRecord; openReportCount: number }>(
      `/api/admin/reports/${reportId}/resolve`,
      {
        method: 'POST',
        body: JSON.stringify({
          decision,
          note: (reportNotes[reportId] ?? '').trim(),
          durationHours: reportDurations[reportId] ?? 24,
        }),
      }
    );
    setResolvingReportId(null);
    if (!res.ok) {
      setAdminError(res.error);
      return;
    }
    onOpenReportCountChange?.(res.data.openReportCount);
    const labelMap: Record<ReportDecision, string> = {
      dismiss: 'Meldung als „In Ordnung“ abgeschlossen.',
      warn: 'Spieler wurde verwarnt.',
      temp_ban: 'Temporäre Sperre verhängt.',
      perm_ban: 'Permanente Sperre verhängt.',
    };
    setAdminNotice(labelMap[decision]);
    await loadAdminOverview();
  }

  async function handleCreateCategory(e: FormEvent) {
    e.preventDefault();
    if (!newCategoryName.trim()) return;
    setAdminError(null);
    setAdminNotice(null);
    const res = await apiFetch<{ category: CategoryRecord }>('/api/admin/categories', {
      method: 'POST',
      body: JSON.stringify({ name: newCategoryName.trim() }),
    });
    if (!res.ok) {
      setAdminError(res.error);
      return;
    }
    setNewCategoryName('');
    setAdminNotice(`Kategorie „${res.data.category.name}“ erstellt.`);
    await loadAdminOverview();
  }

  async function handleRenameCategory(catId: string) {
    if (!editingCatName.trim()) return;
    const res = await apiFetch<{ category: CategoryRecord }>(`/api/admin/categories/${catId}`, {
      method: 'PATCH',
      body: JSON.stringify({ name: editingCatName.trim() }),
    });
    if (!res.ok) {
      setAdminError(res.error);
      return;
    }
    setEditingCatId(null);
    setAdminNotice('Kategorie umbenannt.');
    await loadAdminOverview();
  }

  async function handleDeleteCategory(catId: string) {
    const res = await apiFetch(`/api/admin/categories/${catId}`, { method: 'DELETE' });
    if (!res.ok) {
      setAdminError(res.error);
      return;
    }
    setAdminNotice('Kategorie entfernt.');
    await loadAdminOverview();
  }

  function startEditQuestion(q: QuestionRecord) {
    setQEditId(q.id);
    setQCatId(q.categoryId);
    setQPoints(q.points);
    setQPrompt(q.prompt);
    setQAnswer(q.answer);
    setQAccepted(q.acceptedAnswers.filter((a) => a !== q.answer).join(', '));
    setQOptions((q.options ?? []).join(', '));
    setQFlagCode(q.flagCode ?? '');
    setQImageUrl(q.imageUrl ?? '');
  }

  function resetQuestionForm() {
    setQEditId(null);
    setQPoints(100);
    setQPrompt('');
    setQAnswer('');
    setQAccepted('');
    setQOptions('');
    setQFlagCode('');
    setQImageUrl('');
  }

  async function handleSaveQuestion(e: FormEvent) {
    e.preventDefault();
    setAdminError(null);
    setAdminNotice(null);
    const parsedOptions = qOptions
      .split(/[,;\n]+/)
      .map((s) => s.trim())
      .filter(Boolean)
      .slice(0, 4);
    const body = {
      categoryId: qCatId,
      points: qPoints,
      prompt: qPrompt.trim(),
      answer: qAnswer.trim(),
      acceptedAnswers: qAccepted,
      options: parsedOptions.length >= 2 ? parsedOptions : null,
      flagCode: qFlagCode.trim().toLowerCase() || undefined,
      imageUrl: qImageUrl.trim() || undefined,
    };
    const res = qEditId
      ? await apiFetch(`/api/admin/questions/${qEditId}`, {
          method: 'PATCH',
          body: JSON.stringify(body),
        })
      : await apiFetch('/api/admin/questions', {
          method: 'POST',
          body: JSON.stringify(body),
        });
    if (!res.ok) {
      setAdminError(res.error);
      return;
    }
    setAdminNotice(qEditId ? 'Frage aktualisiert.' : 'Frage hinzugefügt.');
    resetQuestionForm();
    await loadAdminOverview();
  }

  async function handleDeleteQuestion(id: string) {
    const res = await apiFetch(`/api/admin/questions/${id}`, { method: 'DELETE' });
    if (!res.ok) {
      setAdminError(res.error);
      return;
    }
    setAdminNotice('Frage gelöscht.');
    await loadAdminOverview();
  }

  async function handleChangeRole(target: PublicUser, role: UserRole) {
    setAdminError(null);
    setAdminNotice(null);
    const res = await apiFetch<{ user: PublicUser }>(`/api/admin/users/${target.id}`, {
      method: 'PATCH',
      body: JSON.stringify({ role }),
    });
    if (!res.ok) {
      setAdminError(res.error);
      return;
    }
    setAdminNotice(`Rolle von ${target.name} auf ${ROLE_LABELS[role]} geändert.`);
    await loadAdminOverview();
  }

  async function handleUnbanUser(target: PublicUser) {
    setAdminError(null);
    setAdminNotice(null);
    const res = await apiFetch<{ user: PublicUser }>(`/api/admin/users/${target.id}`, {
      method: 'PATCH',
      body: JSON.stringify({ unban: true }),
    });
    if (!res.ok) {
      setAdminError(res.error);
      return;
    }
    setAdminNotice(`Sperre von ${target.name} aufgehoben.`);
    await loadAdminOverview();
  }

  async function handleDeleteBan(target: PublicUser) {
    setAdminError(null);
    setAdminNotice(null);
    const res = await apiFetch<{ user: PublicUser }>(`/api/admin/users/${target.id}/ban`, {
      method: 'DELETE',
    });
    if (!res.ok) {
      setAdminError(res.error);
      return;
    }
    setAdminNotice(`Sperre von ${target.name} nachträglich gelöscht.`);
    await loadAdminOverview();
  }

  async function handleDeleteWarning(target: PublicUser, warningId: string) {
    setAdminError(null);
    setAdminNotice(null);
    const res = await apiFetch<{ user: PublicUser }>(
      `/api/admin/users/${target.id}/warnings/${warningId}`,
      { method: 'DELETE' }
    );
    if (!res.ok) {
      setAdminError(res.error);
      return;
    }
    setAdminNotice(`Verwarnung von ${target.name} gelöscht.`);
    await loadAdminOverview();
  }

  async function handleDeleteReport(reportId: string) {
    setAdminError(null);
    setAdminNotice(null);
    const res = await apiFetch<{ ok: boolean; openReportCount: number }>(
      `/api/admin/reports/${reportId}`,
      { method: 'DELETE' }
    );
    if (!res.ok) {
      setAdminError(res.error);
      return;
    }
    if (onOpenReportCountChange) onOpenReportCountChange(res.data.openReportCount);
    setAdminNotice('Meldung / Sanktionseintrag gelöscht.');
    await loadAdminOverview();
  }

  async function handleSanctionUser(target: PublicUser, action: 'warn' | 'temp' | 'perm') {
    setAdminError(null);
    setAdminNotice(null);
    const payload =
      action === 'warn'
        ? { warnReason: sanctionReason.trim() || 'Verwarnung durch die Administration.' }
        : {
            banMode: action,
            durationHours: sanctionHours,
            banReason: sanctionReason.trim() || 'Sperre durch die Administration.',
          };
    const res = await apiFetch<{ user: PublicUser }>(`/api/admin/users/${target.id}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      setAdminError(res.error);
      return;
    }
    setSanctionUserId(null);
    setSanctionReason('');
    setAdminNotice(
      action === 'warn'
        ? `${target.name} wurde verwarnt.`
        : action === 'temp'
          ? `${target.name} wurde temporär gesperrt.`
          : `${target.name} wurde dauerhaft gesperrt.`
    );
    await loadAdminOverview();
  }

  async function handleResetUserPassword(targetId: string) {
    if (resetPasswordVal.length < 6) {
      setAdminError('Neues Passwort muss mindestens 6 Zeichen lang sein.');
      return;
    }
    const res = await apiFetch(`/api/admin/users/${targetId}`, {
      method: 'PATCH',
      body: JSON.stringify({ newPassword: resetPasswordVal }),
    });
    if (!res.ok) {
      setAdminError(res.error);
      return;
    }
    setResetUserId(null);
    setResetPasswordVal('');
    setAdminNotice('Passwort zurückgesetzt.');
  }

  async function handleDeleteUser(targetId: string) {
    const res = await apiFetch(`/api/admin/users/${targetId}`, { method: 'DELETE' });
    if (!res.ok) {
      setAdminError(res.error);
      return;
    }
    setAdminNotice('Account gelöscht.');
    await loadAdminOverview();
  }

  const visibleQuestions =
    filterCatId === 'all' ? questions : questions.filter((q) => q.categoryId === filterCatId);
  const currentOpenCount = reports.length > 0 ? reports.filter((r) => r.status === 'open').length : openReportCount;
  const visibleReports = reportFilter === 'open' ? reports.filter((r) => r.status === 'open') : reports;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-2.5 sm:p-4 bg-black/75 backdrop-blur-sm">
      <div className="w-full max-w-4xl max-h-[92dvh] flex flex-col rounded-2xl bg-[#0b162c] border border-sky-500/40 shadow-2xl overflow-hidden anim-modal-pop">
        {/* Header */}
        <div className="px-4 sm:px-6 py-3.5 sm:py-4 border-b border-slate-800 flex items-center justify-between gap-2 sm:gap-4">
          <div className="flex flex-wrap items-center gap-2 sm:gap-3 min-w-0">
            <h2 className="text-lg sm:text-xl font-bold text-white truncate">Einstellungen</h2>
            <div className="flex items-center gap-1 p-1 rounded-lg bg-[#060c1a]">
              <button
                type="button"
                onClick={() => setTab('profile')}
                className={`px-3 py-1.5 rounded-md text-xs font-semibold flex items-center gap-1.5 cursor-pointer transition-colors ${
                  tab === 'profile' ? 'bg-[#1a4380] text-white' : 'text-slate-400 hover:text-white'
                }`}
              >
                <User className="w-3.5 h-3.5" />
                Profil
              </button>
              {canModerate && (
                <button
                  type="button"
                  onClick={() => setTab('admin')}
                  className={`px-3 py-1.5 rounded-md text-xs font-semibold flex items-center gap-1.5 cursor-pointer transition-colors ${
                    tab === 'admin' ? 'bg-[#b31234] text-white' : 'text-slate-400 hover:text-white'
                  }`}
                >
                  <Shield className="w-3.5 h-3.5" />
                  <span>{canAccounts ? 'Admin' : 'Moderation'}</span>
                  {currentOpenCount > 0 && (
                    <span className="inline-flex items-center justify-center min-w-[18px] h-[18px] px-1 rounded-full bg-amber-400 text-slate-950 text-[10px] font-extrabold tabular-nums">
                      {currentOpenCount}
                    </span>
                  )}
                </button>
              )}
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Schließen"
            className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6">
          {tab === 'profile' && (
            <form onSubmit={handleSaveProfile} className="max-w-lg space-y-5">
              <div className="flex flex-wrap items-center gap-4 p-4 rounded-xl bg-[#060c1a] border border-slate-800">
                <PlayerAvatar src={user.avatarUrl} name={profileName || user.name} size="xl" />
                <div className="min-w-0 flex-1 space-y-1.5">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <p className="font-bold text-white text-base sm:text-lg truncate">
                      {profileName || user.name}
                    </p>
                    <RoleBadgeIcon role={user.role} size="sm" />
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-xs sm:text-sm text-slate-300">
                      @{user.username}
                    </span>
                    <RolePill role={user.role} />
                  </div>
                </div>
              </div>

              <div className="space-y-2.5">
                <p className="text-sm font-medium text-slate-200">
                  Eigenes Profilbild oder GIF hochladen
                </p>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/png,image/jpeg,image/webp,image/gif"
                  className="hidden"
                  onChange={(e) => void handleAvatarSelected(e)}
                />
                <div className="flex flex-wrap items-center gap-2.5">
                  <button
                    type="button"
                    disabled={uploadingAvatar}
                    onClick={() => fileInputRef.current?.click()}
                    className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#1a4380] hover:bg-[#2356a3] border border-sky-400/70 text-white text-sm font-semibold cursor-pointer disabled:opacity-60 min-h-[44px]"
                  >
                    <ImagePlus className="w-4 h-4" />
                    {uploadingAvatar ? 'Lädt hoch…' : 'Bild / GIF wählen'}
                  </button>
                  {user.avatarUrl && (
                    <button
                      type="button"
                      disabled={uploadingAvatar}
                      onClick={() => void handleRemoveAvatar()}
                      className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#060c1a] hover:bg-rose-950/60 border border-slate-700 hover:border-rose-400/60 text-rose-200 text-sm font-semibold cursor-pointer disabled:opacity-60 min-h-[44px]"
                    >
                      <Trash2 className="w-4 h-4" />
                      Bild entfernen
                    </button>
                  )}
                </div>
                <p className="text-xs text-slate-400">
                  Erlaubt: PNG, JPG, WebP oder animiertes GIF (maximal 1,5 MB).
                </p>
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-200 mb-1.5">
                  Anzeigename
                </label>
                <input
                  type="text"
                  required
                  minLength={2}
                  maxLength={40}
                  value={profileName}
                  onChange={(e) => setProfileName(e.target.value)}
                  className="w-full rounded-xl bg-[#060c1a] border border-slate-700 focus:border-sky-400 focus:outline-none px-4 py-2.5 text-white min-h-[44px]"
                />
              </div>

              <div className="pt-2 border-t border-slate-800 space-y-3">
                <p className="text-sm font-semibold text-slate-200">
                  Passwort ändern (optional)
                </p>
                <input
                  type="password"
                  placeholder="Aktuelles Passwort"
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  className="w-full rounded-xl bg-[#060c1a] border border-slate-700 focus:border-sky-400 focus:outline-none px-4 py-2.5 text-white"
                />
                <input
                  type="password"
                  placeholder="Neues Passwort (min. 6 Zeichen)"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  className="w-full rounded-xl bg-[#060c1a] border border-slate-700 focus:border-sky-400 focus:outline-none px-4 py-2.5 text-white"
                />
              </div>

              {profileMsg && (
                <div
                  className={`rounded-xl px-4 py-2.5 text-sm border ${
                    profileMsg.tone === 'ok'
                      ? 'bg-emerald-950/70 border-emerald-500/50 text-emerald-200'
                      : 'bg-rose-950/70 border-rose-500/50 text-rose-200'
                  }`}
                >
                  {profileMsg.text}
                </div>
              )}

              <button
                type="submit"
                disabled={savingProfile}
                className="px-6 py-2.5 rounded-xl point-tile text-white font-bold text-sm cursor-pointer disabled:opacity-60 min-h-[44px]"
              >
                {savingProfile ? 'Speichert…' : 'Änderungen speichern'}
              </button>
            </form>
          )}

          {tab === 'admin' && canModerate && (
            <div className="space-y-5">
              {/* Sub tabs */}
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setAdminSub('reports')}
                  className={`px-4 py-2 rounded-lg text-sm font-semibold cursor-pointer border flex items-center gap-1.5 ${
                    adminSub === 'reports'
                      ? 'bg-[#b31234] border-rose-400 text-white'
                      : 'bg-[#060c1a] border-slate-700 text-slate-300'
                  }`}
                >
                  <Flag className="w-4 h-4" />
                  Beschwerden ({currentOpenCount})
                </button>
                {canRooms && (
                  <button
                    type="button"
                    onClick={() => setAdminSub('rooms')}
                    className={`px-4 py-2 rounded-lg text-sm font-semibold cursor-pointer border flex items-center gap-1.5 ${
                      adminSub === 'rooms'
                        ? 'bg-[#1a4380] border-sky-400 text-white'
                        : 'bg-[#060c1a] border-slate-700 text-slate-300'
                    }`}
                  >
                    <Globe2 className="w-4 h-4" />
                    Räume ({adminRooms.length})
                  </button>
                )}
                {canContent && (
                  <>
                    <button
                      type="button"
                      onClick={() => setAdminSub('questions')}
                      className={`px-4 py-2 rounded-lg text-sm font-semibold cursor-pointer border ${
                        adminSub === 'questions'
                          ? 'bg-[#1a4380] border-sky-400 text-white'
                          : 'bg-[#060c1a] border-slate-700 text-slate-300'
                      }`}
                    >
                      Fragen & Antworten ({questions.length})
                    </button>
                    <button
                      type="button"
                      onClick={() => setAdminSub('categories')}
                      className={`px-4 py-2 rounded-lg text-sm font-semibold cursor-pointer border ${
                        adminSub === 'categories'
                          ? 'bg-[#1a4380] border-sky-400 text-white'
                          : 'bg-[#060c1a] border-slate-700 text-slate-300'
                      }`}
                    >
                      Kategorien ({categories.length})
                    </button>
                  </>
                )}
                {canAccounts && (
                  <button
                    type="button"
                    onClick={() => setAdminSub('accounts')}
                    className={`px-4 py-2 rounded-lg text-sm font-semibold cursor-pointer border flex items-center gap-1.5 ${
                      adminSub === 'accounts'
                        ? 'bg-[#1a4380] border-sky-400 text-white'
                        : 'bg-[#060c1a] border-slate-700 text-slate-300'
                    }`}
                  >
                    <Users className="w-4 h-4" />
                    Accounts ({users.length})
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setAdminSub('audit')}
                  className={`px-4 py-2 rounded-lg text-sm font-semibold cursor-pointer border flex items-center gap-1.5 ${
                    adminSub === 'audit'
                      ? 'bg-[#1a4380] border-sky-400 text-white'
                      : 'bg-[#060c1a] border-slate-700 text-slate-300'
                  }`}
                >
                  <ClipboardList className="w-4 h-4" />
                  Protokoll
                </button>
              </div>

              {adminError && (
                <div className="rounded-xl bg-rose-950/75 border border-rose-500/50 px-4 py-2.5 text-sm text-rose-200">
                  {adminError}
                </div>
              )}
              {adminNotice && (
                <div className="rounded-xl bg-emerald-950/70 border border-emerald-500/50 px-4 py-2.5 text-sm text-emerald-200">
                  {adminNotice}
                </div>
              )}

              {/* Moderation: Reports / Beschwerden */}
              {adminSub === 'reports' && (
                <div className="space-y-4">
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setReportFilter('open')}
                      className={`px-3 py-1.5 rounded-lg text-xs font-semibold border cursor-pointer ${
                        reportFilter === 'open'
                          ? 'bg-amber-600/80 border-amber-300 text-white'
                          : 'bg-[#060c1a] border-slate-700 text-slate-400'
                      }`}
                    >
                      Offen ({reports.filter((r) => r.status === 'open').length})
                    </button>
                    <button
                      type="button"
                      onClick={() => setReportFilter('all')}
                      className={`px-3 py-1.5 rounded-lg text-xs font-semibold border cursor-pointer ${
                        reportFilter === 'all'
                          ? 'bg-[#1a4380] border-sky-400 text-white'
                          : 'bg-[#060c1a] border-slate-700 text-slate-400'
                      }`}
                    >
                      Alle ({reports.length})
                    </button>
                  </div>

                  {visibleReports.length === 0 ? (
                    <div className="rounded-xl bg-[#060c1a] border border-slate-800 px-5 py-10 text-center text-sm text-slate-400">
                      {reportFilter === 'open'
                        ? 'Aktuell gibt es keine offenen Beschwerden.'
                        : 'Es liegen noch keine Meldungen vor.'}
                    </div>
                  ) : (
                    <div className="space-y-3">
                      {visibleReports.map((r) => {
                        const statusMeta = REPORT_STATUS_META[r.status];
                        const maySanction = canModerateTarget(
                          user.role,
                          r.reportedRole,
                          r.reportedUsername
                        );
                        const isBusy = resolvingReportId === r.id;
                        return (
                          <div
                            key={r.id}
                            className="rounded-xl bg-[#060c1a] border border-slate-800 p-4 space-y-3"
                          >
                            <div className="flex flex-wrap items-start justify-between gap-2">
                              <div className="space-y-1 min-w-0">
                                <div className="flex flex-wrap items-center gap-2">
                                  <span className="font-bold text-white text-sm sm:text-base flex items-center gap-1">
                                    {r.reportedName}
                                    <RoleBadgeIcon role={r.reportedRole} size="xs" />
                                  </span>
                                  <span className="text-xs font-mono text-slate-400">
                                    @{r.reportedUsername}
                                  </span>
                                  <RolePill role={r.reportedRole} />
                                </div>
                                <p className="text-xs text-slate-400">
                                  Gemeldet von{' '}
                                  <span className="text-slate-200 font-medium">{r.reporterName}</span>{' '}
                                  (@{r.reporterUsername})
                                  {r.roomCode ? ` · Raum ${r.roomCode}` : ''}
                                  {' · '}
                                  {formatDateTime(r.createdAt)}
                                </p>
                              </div>
                              <span
                                className={`inline-flex items-center px-2.5 py-1 rounded-full border text-xs font-bold whitespace-nowrap ${statusMeta.cls}`}
                              >
                                {statusMeta.label}
                              </span>
                            </div>

                            <div className="rounded-lg bg-[#0b162c] border border-slate-800 px-3.5 py-2.5 space-y-1">
                              <p className="text-xs font-bold uppercase tracking-wide text-rose-300">
                                Grund: {r.reason}
                              </p>
                              {r.details && (
                                <p className="text-sm text-slate-200 whitespace-pre-wrap break-words">
                                  {r.details}
                                </p>
                              )}
                            </div>

                            {r.status === 'open' ? (
                              <div className="space-y-2.5 pt-1">
                                <div className="flex flex-col sm:flex-row gap-2">
                                  <input
                                    type="text"
                                    maxLength={300}
                                    placeholder="Optionale Begründung / Notiz für den Spieler…"
                                    value={reportNotes[r.id] ?? ''}
                                    onChange={(e) =>
                                      setReportNotes((prev) => ({ ...prev, [r.id]: e.target.value }))
                                    }
                                    className="flex-1 rounded-lg bg-[#0b162c] border border-slate-700 px-3 py-2 text-xs text-white"
                                  />
                                  <select
                                    value={reportDurations[r.id] ?? 24}
                                    onChange={(e) =>
                                      setReportDurations((prev) => ({
                                        ...prev,
                                        [r.id]: Number(e.target.value),
                                      }))
                                    }
                                    className="rounded-lg bg-[#0b162c] border border-slate-700 px-3 py-2 text-xs text-white"
                                    aria-label="Dauer der temporären Sperre"
                                  >
                                    {BAN_DURATIONS.map((d) => (
                                      <option key={d.hours} value={d.hours}>
                                        Temp. Dauer: {d.label}
                                      </option>
                                    ))}
                                  </select>
                                </div>

                                <div className="flex flex-wrap items-center gap-2">
                                  <button
                                    type="button"
                                    disabled={isBusy}
                                    onClick={() => void handleResolveReport(r.id, 'dismiss')}
                                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-600 text-slate-100 text-xs font-semibold cursor-pointer disabled:opacity-50"
                                  >
                                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                                    In Ordnung
                                  </button>
                                  {maySanction ? (
                                    <>
                                      <button
                                        type="button"
                                        disabled={isBusy}
                                        onClick={() => void handleResolveReport(r.id, 'warn')}
                                        className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-amber-950/80 hover:bg-amber-900 border border-amber-400/70 text-amber-100 text-xs font-semibold cursor-pointer disabled:opacity-50"
                                      >
                                        <AlertTriangle className="w-3.5 h-3.5" />
                                        Verwarnen
                                      </button>
                                      <button
                                        type="button"
                                        disabled={isBusy}
                                        onClick={() => void handleResolveReport(r.id, 'temp_ban')}
                                        className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-rose-950/85 hover:bg-rose-900 border border-rose-400/70 text-rose-100 text-xs font-semibold cursor-pointer disabled:opacity-50"
                                      >
                                        <Ban className="w-3.5 h-3.5" />
                                        Temp. Sperre
                                      </button>
                                      <button
                                        type="button"
                                        disabled={isBusy}
                                        onClick={() =>
                                          setPendingConfirm({
                                            title: `${r.reportedName} permanent sperren?`,
                                            description:
                                              'Der Account wird dauerhaft gesperrt, sofort abgemeldet und aus aktiven Lobbys entfernt.',
                                            confirmLabel: 'Ja, permanent sperren',
                                            onConfirm: () => {
                                              setPendingConfirm(null);
                                              void handleResolveReport(r.id, 'perm_ban');
                                            },
                                          })
                                        }
                                        className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-red-800 hover:bg-red-700 border border-red-300 text-white text-xs font-bold cursor-pointer disabled:opacity-50"
                                      >
                                        <Ban className="w-3.5 h-3.5" />
                                        Perm. Sperre
                                      </button>
                                    </>
                                  ) : (
                                    <span className="text-xs text-slate-400">
                                      Deine Rolle darf diesen Account nicht sanktionieren.
                                    </span>
                                  )}
                                  {canDeleteSanc && (
                                    <button
                                      type="button"
                                      disabled={isBusy}
                                      onClick={() =>
                                        setPendingConfirm({
                                          title: 'Meldung löschen?',
                                          description: `Die Meldung gegen ${r.reportedName} wird dauerhaft aus der Liste entfernt.`,
                                          confirmLabel: 'Ja, löschen',
                                          onConfirm: () => {
                                            setPendingConfirm(null);
                                            void handleDeleteReport(r.id);
                                          },
                                        })
                                      }
                                      className="inline-flex items-center gap-1 px-2.5 py-2 rounded-lg bg-[#0b162c] hover:bg-rose-950/70 border border-slate-700 hover:border-rose-400/60 text-rose-300 text-xs font-semibold cursor-pointer ml-auto"
                                      title="Meldung löschen"
                                    >
                                      <Trash2 className="w-3.5 h-3.5" />
                                      Löschen
                                    </button>
                                  )}
                                </div>
                              </div>
                            ) : (
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <p className="text-xs text-slate-400">
                                  Bearbeitet von{' '}
                                  <span className="text-slate-200 font-medium">
                                    {r.resolvedByName ?? 'Team'}
                                  </span>
                                  {r.resolvedByRole ? ` (${ROLE_LABELS[r.resolvedByRole]})` : ''}
                                  {r.resolvedAt ? ` · ${formatDateTime(r.resolvedAt)}` : ''}
                                  {r.resolutionNote ? ` · Notiz: „${r.resolutionNote}“` : ''}
                                </p>
                                {canDeleteSanc && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setPendingConfirm({
                                        title: 'Sanktionseintrag löschen?',
                                        description: `Dieser bearbeitete Eintrag für ${r.reportedName} wird dauerhaft entfernt. (Aktive Sperren/Verwarnungen können zusätzlich im Tab „Accounts“ gelöscht werden.)`,
                                        confirmLabel: 'Ja, löschen',
                                        onConfirm: () => {
                                          setPendingConfirm(null);
                                          void handleDeleteReport(r.id);
                                        },
                                      })
                                    }
                                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#0b162c] hover:bg-rose-950/70 border border-slate-700 hover:border-rose-400/60 text-rose-300 text-xs font-semibold cursor-pointer shrink-0"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                    Eintrag löschen
                                  </button>
                                )}
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}

              {/* Admin: Accounts */}
              {adminSub === 'accounts' && canAccounts && (
                <div className="divide-y divide-slate-800 border border-slate-800 rounded-xl bg-[#060c1a]">
                  {users.map((u) => {
                    const isSelf = u.id === user.id;
                    const canManageThis = !isSelf && canModerateTarget(user.role, u.role, u.username);
                    const banned = isUserCurrentlyBanned(u);
                    return (
                      <div key={u.id} className="p-4 space-y-2.5">
                        <div className="flex flex-wrap items-center justify-between gap-3">
                          <div className="flex items-center gap-3 min-w-0">
                            <PlayerAvatar src={u.avatarUrl} name={u.name} size="sm" />
                            <div className="min-w-0">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span className="font-semibold text-white truncate">
                                  {u.name}
                                  {isSelf ? ' (Du)' : ''}
                                </span>
                                <RoleBadgeIcon role={u.role} size="xs" />
                                <RolePill role={u.role} />
                                {banned && (
                                  <span className="px-2 py-0.5 rounded-full bg-rose-950 border border-rose-400/80 text-rose-200 text-[10px] font-bold">
                                    {u.permanentlyBanned ? 'Perm. gesperrt' : 'Temp. gesperrt'}
                                  </span>
                                )}
                              </div>
                              <p className="text-xs text-slate-400 truncate mt-0.5">
                                <span className="font-mono">@{u.username}</span>
                                {u.warnings.length > 0 && ` · ${u.warnings.length} Verwarnung(en)`}
                                {!u.permanentlyBanned && banned && u.bannedUntil
                                  ? ` · bis ${formatDateTime(u.bannedUntil)}`
                                  : ''}
                              </p>
                            </div>
                          </div>

                          <div className="flex flex-wrap items-center gap-2">
                            {canRoles && canManageThis && (
                              <select
                                value={u.role}
                                onChange={(e) => void handleChangeRole(u, e.target.value as UserRole)}
                                className="rounded-lg bg-[#0b162c] border border-slate-600 px-2.5 py-1.5 text-xs text-white cursor-pointer"
                                aria-label={`Rolle für ${u.name}`}
                              >
                                {assignableRoles.map((roleOpt) => (
                                  <option key={roleOpt} value={roleOpt}>
                                    {ROLE_LABELS[roleOpt]}
                                  </option>
                                ))}
                              </select>
                            )}

                            {(canManageThis || canDeleteSanc) && banned && (
                              <button
                                type="button"
                                onClick={() =>
                                  canDeleteSanc
                                    ? setPendingConfirm({
                                        title: `Sperre von „${u.name}“ löschen?`,
                                        description:
                                          'Die aktive Sperre wird vollständig gelöscht und im Moderations-Protokoll vermerkt.',
                                        confirmLabel: 'Ja, Sperre löschen',
                                        onConfirm: () => {
                                          setPendingConfirm(null);
                                          void handleDeleteBan(u);
                                        },
                                      })
                                    : void handleUnbanUser(u)
                                }
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-950/80 border border-emerald-400/70 text-emerald-200 text-xs font-semibold cursor-pointer"
                              >
                                <ShieldCheck className="w-3.5 h-3.5" />
                                {canDeleteSanc ? 'Sperre löschen' : 'Sperre aufheben'}
                              </button>
                            )}

                            {canManageThis && (
                              <button
                                type="button"
                                onClick={() =>
                                  setSanctionUserId((prev) => (prev === u.id ? null : u.id))
                                }
                                className="px-2.5 py-1.5 rounded-lg bg-[#0d1b34] border border-amber-500/50 text-xs text-amber-200 hover:bg-amber-950/60 cursor-pointer"
                              >
                                Sanktion
                              </button>
                            )}

                            {canManageThis && (
                              resetUserId === u.id ? (
                                <div className="flex items-center gap-1.5">
                                  <input
                                    type="password"
                                    placeholder="Neues Passwort"
                                    value={resetPasswordVal}
                                    onChange={(e) => setResetPasswordVal(e.target.value)}
                                    className="w-32 rounded-lg bg-[#0b162c] border border-slate-600 px-2.5 py-1.5 text-xs text-white"
                                  />
                                  <button
                                    type="button"
                                    onClick={() => void handleResetUserPassword(u.id)}
                                    className="px-2.5 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-semibold cursor-pointer"
                                  >
                                    OK
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setResetUserId(null);
                                      setResetPasswordVal('');
                                    }}
                                    className="px-2 py-1.5 text-xs text-slate-400 cursor-pointer"
                                  >
                                    Abbr.
                                  </button>
                                </div>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => setResetUserId(u.id)}
                                  className="px-2.5 py-1.5 rounded-lg bg-[#0d1b34] border border-slate-700 text-xs text-slate-200 hover:border-sky-400 cursor-pointer"
                                >
                                  Passwort
                                </button>
                              )
                            )}

                            {canManageThis && (
                              <button
                                type="button"
                                onClick={() =>
                                  setPendingConfirm({
                                    title: `Account „${u.name}“ löschen?`,
                                    description: `Der Account @${u.username} wird unwiderruflich entfernt. Dieser Schritt kann nicht rückgängig gemacht werden.`,
                                    confirmLabel: 'Ja, Account löschen',
                                    onConfirm: () => {
                                      setPendingConfirm(null);
                                      void handleDeleteUser(u.id);
                                    },
                                  })
                                }
                                className="p-1.5 rounded-lg text-rose-400 hover:bg-rose-950/60 cursor-pointer"
                                title="Löschen"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            )}
                          </div>
                        </div>

                        {canManageThis && sanctionUserId === u.id && (
                          <div className="rounded-lg bg-[#0b162c] border border-slate-700 p-3 space-y-2">
                            <div className="flex flex-col sm:flex-row gap-2">
                              <input
                                type="text"
                                maxLength={300}
                                placeholder="Grund für Verwarnung oder Sperre…"
                                value={sanctionReason}
                                onChange={(e) => setSanctionReason(e.target.value)}
                                className="flex-1 rounded-lg bg-[#060c1a] border border-slate-700 px-3 py-1.5 text-xs text-white"
                              />
                              <select
                                value={sanctionHours}
                                onChange={(e) => setSanctionHours(Number(e.target.value))}
                                className="rounded-lg bg-[#060c1a] border border-slate-700 px-2.5 py-1.5 text-xs text-white"
                              >
                                {BAN_DURATIONS.map((d) => (
                                  <option key={d.hours} value={d.hours}>
                                    {d.label}
                                  </option>
                                ))}
                              </select>
                            </div>
                            <div className="flex flex-wrap items-center gap-2">
                              <button
                                type="button"
                                onClick={() => void handleSanctionUser(u, 'warn')}
                                className="px-3 py-1.5 rounded-lg bg-amber-900 border border-amber-400/70 text-amber-100 text-xs font-semibold cursor-pointer"
                              >
                                Verwarnen
                              </button>
                              <button
                                type="button"
                                onClick={() => void handleSanctionUser(u, 'temp')}
                                className="px-3 py-1.5 rounded-lg bg-rose-900 border border-rose-400/70 text-rose-100 text-xs font-semibold cursor-pointer"
                              >
                                Temp. sperren
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  setPendingConfirm({
                                    title: `${u.name} permanent sperren?`,
                                    description:
                                      'Der Account wird dauerhaft gesperrt, sofort abgemeldet und aus aktiven Lobbys entfernt.',
                                    confirmLabel: 'Ja, permanent sperren',
                                    onConfirm: () => {
                                      setPendingConfirm(null);
                                      void handleSanctionUser(u, 'perm');
                                    },
                                  })
                                }
                                className="px-3 py-1.5 rounded-lg bg-red-700 border border-red-300 text-white text-xs font-bold cursor-pointer"
                              >
                                Perm. sperren
                              </button>
                              <button
                                type="button"
                                onClick={() => setSanctionUserId(null)}
                                className="px-2 py-1.5 text-xs text-slate-400 cursor-pointer"
                              >
                                Abbrechen
                              </button>
                            </div>
                          </div>
                        )}
                        {canDeleteSanc && u.warnings.length > 0 && (
                          <div className="rounded-lg bg-[#0b162c]/90 border border-amber-500/30 p-3 space-y-2">
                            <p className="text-[11px] font-bold uppercase tracking-wider text-amber-300">
                              Verwarnungen ({u.warnings.length})
                            </p>
                            <div className="space-y-1.5">
                              {u.warnings.map((w) => (
                                <div
                                  key={w.id}
                                  className="flex items-start justify-between gap-2 rounded-lg bg-[#060c1a] border border-slate-800 px-3 py-2 text-xs"
                                >
                                  <div className="min-w-0 space-y-0.5">
                                    <p className="text-amber-100 break-words">{w.reason}</p>
                                    <p className="text-[11px] text-slate-400">
                                      Von {w.issuedBy} · {formatDateTime(w.issuedAt)}
                                    </p>
                                  </div>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setPendingConfirm({
                                        title: 'Verwarnung löschen?',
                                        description: `Die Verwarnung „${w.reason}“ wird dauerhaft vom Account ${u.name} entfernt.`,
                                        confirmLabel: 'Ja, löschen',
                                        onConfirm: () => {
                                          setPendingConfirm(null);
                                          void handleDeleteWarning(u, w.id);
                                        },
                                      })
                                    }
                                    className="p-1.5 rounded-lg text-rose-400 hover:bg-rose-950/60 shrink-0 cursor-pointer"
                                    title="Verwarnung löschen"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                              ))}
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}

              {/* Admin: Categories */}
              {adminSub === 'categories' && canContent && (
                <div className="space-y-4">
                  <form onSubmit={handleCreateCategory} className="flex gap-2">
                    <input
                      type="text"
                      required
                      minLength={2}
                      maxLength={40}
                      placeholder="Neue Kategorie, z. B. Geschichte"
                      value={newCategoryName}
                      onChange={(e) => setNewCategoryName(e.target.value)}
                      className="flex-1 rounded-xl bg-[#060c1a] border border-slate-700 focus:border-sky-400 focus:outline-none px-4 py-2.5 text-sm text-white"
                    />
                    <button
                      type="submit"
                      className="px-4 py-2.5 rounded-xl cat-tile text-white text-sm font-bold flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                    >
                      <FolderPlus className="w-4 h-4" />
                      Hinzufügen
                    </button>
                  </form>

                  <div className="divide-y divide-slate-800 border border-slate-800 rounded-xl bg-[#060c1a]">
                    {categories.map((cat) => {
                      const count = questions.filter((q) => q.categoryId === cat.id).length;
                      return (
                        <div key={cat.id} className="p-3.5 flex items-center justify-between gap-3">
                          {editingCatId === cat.id ? (
                            <div className="flex-1 flex items-center gap-2">
                              <input
                                type="text"
                                value={editingCatName}
                                onChange={(e) => setEditingCatName(e.target.value)}
                                className="flex-1 rounded-lg bg-[#0b162c] border border-sky-400 px-3 py-1.5 text-sm text-white"
                              />
                              <button
                                type="button"
                                onClick={() => void handleRenameCategory(cat.id)}
                                className="px-3 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-semibold cursor-pointer"
                              >
                                Speichern
                              </button>
                              <button
                                type="button"
                                onClick={() => setEditingCatId(null)}
                                className="px-2 py-1.5 text-xs text-slate-400 cursor-pointer"
                              >
                                Abbrechen
                              </button>
                            </div>
                          ) : (
                            <>
                              <div>
                                <span className="font-semibold text-white">{cat.name}</span>
                                <span className="ml-2 text-xs text-slate-400 tabular-nums">
                                  · {count} Fragen
                                </span>
                              </div>
                              <div className="flex items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => {
                                    setEditingCatId(cat.id);
                                    setEditingCatName(cat.name);
                                  }}
                                  className="p-1.5 rounded-lg text-slate-300 hover:text-white hover:bg-slate-800 cursor-pointer"
                                  title="Umbenennen"
                                >
                                  <Pencil className="w-4 h-4" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    setPendingConfirm({
                                      title: `Kategorie „${cat.name}“ löschen?`,
                                      description: `Die Kategorie und alle ${count} zugehörigen Fragen werden dauerhaft gelöscht.`,
                                      confirmLabel: 'Ja, Kategorie löschen',
                                      onConfirm: () => {
                                        setPendingConfirm(null);
                                        void handleDeleteCategory(cat.id);
                                      },
                                    })
                                  }
                                  className="p-1.5 rounded-lg text-rose-400 hover:bg-rose-950/60 cursor-pointer"
                                  title="Löschen"
                                >
                                  <Trash2 className="w-4 h-4" />
                                </button>
                              </div>
                            </>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Admin: Questions */}
              {adminSub === 'questions' && canContent && (
                <div className="space-y-5">
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-[#060c1a] border border-slate-700/80 px-4 py-3">
                    <span className="text-xs font-semibold text-slate-300">
                      Fragebank sichern oder per JSON erweitern
                    </span>
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => void handleExportQuestions()}
                        disabled={exportingQuestions}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#0b162c] border border-slate-600 hover:border-sky-400 text-xs font-semibold text-slate-100 cursor-pointer disabled:opacity-50"
                      >
                        <Download className="w-3.5 h-3.5 text-sky-300" />
                        {exportingQuestions ? 'Exportiere…' : 'JSON exportieren'}
                      </button>
                      <input
                        ref={importFileInputRef}
                        type="file"
                        accept="application/json,.json"
                        className="hidden"
                        onChange={(e) => void handleImportQuestionsFile(e)}
                      />
                      <button
                        type="button"
                        onClick={() => importFileInputRef.current?.click()}
                        disabled={importingQuestions}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#1a4380] hover:bg-[#23549e] text-xs font-semibold text-white cursor-pointer disabled:opacity-50"
                      >
                        <Upload className="w-3.5 h-3.5" />
                        {importingQuestions ? 'Importiere…' : 'JSON importieren'}
                      </button>
                    </div>
                  </div>
                  <form
                    onSubmit={handleSaveQuestion}
                    className="rounded-xl bg-[#060c1a] border border-slate-700/80 p-4 space-y-3"
                  >
                    <div className="flex items-center justify-between">
                      <h3 className="text-sm font-bold text-white flex items-center gap-1.5">
                        <Plus className="w-4 h-4 text-sky-300" />
                        {qEditId ? 'Frage bearbeiten' : 'Neue Frage anlegen'}
                      </h3>
                      {qEditId && (
                        <button
                          type="button"
                          onClick={resetQuestionForm}
                          className="text-xs text-slate-400 hover:text-white cursor-pointer"
                        >
                          Abbrechen
                        </button>
                      )}
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <select
                        value={qCatId}
                        onChange={(e) => setQCatId(e.target.value)}
                        required
                        className="sm:col-span-2 rounded-lg bg-[#0b162c] border border-slate-700 px-3 py-2 text-sm text-white"
                      >
                        {categories.map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.name}
                          </option>
                        ))}
                      </select>
                      <select
                        value={qPoints}
                        onChange={(e) => setQPoints(Number(e.target.value) as PointValue)}
                        className="rounded-lg bg-[#0b162c] border border-slate-700 px-3 py-2 text-sm text-white tabular-nums"
                      >
                        {POINT_VALUES.map((pt) => (
                          <option key={pt} value={pt}>
                            {pt} Punkte
                          </option>
                        ))}
                      </select>
                    </div>
                    <input
                      type="text"
                      required
                      minLength={4}
                      maxLength={320}
                      placeholder="Frage eingeben…"
                      value={qPrompt}
                      onChange={(e) => setQPrompt(e.target.value)}
                      className="w-full rounded-lg bg-[#0b162c] border border-slate-700 px-3 py-2 text-sm text-white"
                    />
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <input
                        type="text"
                        required
                        maxLength={120}
                        placeholder="Hauptantwort (z. B. das heißt)"
                        value={qAnswer}
                        onChange={(e) => setQAnswer(e.target.value)}
                        className="rounded-lg bg-[#0b162c] border border-slate-700 px-3 py-2 text-sm text-white"
                      />
                      <input
                        type="text"
                        placeholder="Weitere akzeptierte Antworten (Komma-getrennt)"
                        value={qAccepted}
                        onChange={(e) => setQAccepted(e.target.value)}
                        className="rounded-lg bg-[#0b162c] border border-slate-700 px-3 py-2 text-sm text-white"
                      />
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <input
                        type="text"
                        maxLength={2}
                        placeholder="Ländercode (Flagge, z. B. de) – optional"
                        value={qFlagCode}
                        onChange={(e) => setQFlagCode(e.target.value.toLowerCase().replace(/[^a-z]/g, '').slice(0, 2))}
                        className="rounded-lg bg-[#0b162c] border border-slate-700 px-3 py-2 text-sm text-white font-mono"
                      />
                      <input
                        type="url"
                        maxLength={500}
                        placeholder="Bild-URL (https://…) – optional"
                        value={qImageUrl}
                        onChange={(e) => setQImageUrl(e.target.value)}
                        className="rounded-lg bg-[#0b162c] border border-slate-700 px-3 py-2 text-sm text-white"
                      />
                    </div>
                    <input
                      type="text"
                      maxLength={450}
                      placeholder="Multiple-Choice-Antworten (bis zu 4, mit Komma getrennt – optional)"
                      value={qOptions}
                      onChange={(e) => setQOptions(e.target.value)}
                      className="w-full rounded-lg bg-[#0b162c] border border-slate-700 px-3 py-2 text-sm text-white"
                    />
                    <button
                      type="submit"
                      className="px-5 py-2 rounded-lg point-tile text-white text-sm font-bold cursor-pointer"
                    >
                      {qEditId ? 'Frage aktualisieren' : 'Frage speichern'}
                    </button>
                  </form>

                  {/* Filter */}
                  <div className="flex items-center gap-2">
                    <span className="text-xs text-slate-400">Filter:</span>
                    <select
                      value={filterCatId}
                      onChange={(e) => setFilterCatId(e.target.value)}
                      className="rounded-lg bg-[#060c1a] border border-slate-700 px-3 py-1.5 text-xs text-white"
                    >
                      <option value="all">Alle Kategorien</option>
                      {categories.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="divide-y divide-slate-800 border border-slate-800 rounded-xl bg-[#060c1a]">
                    {visibleQuestions.map((q) => {
                      const catName =
                        categories.find((c) => c.id === q.categoryId)?.name ?? 'Kategorie';
                      return (
                        <div key={q.id} className="p-3.5 flex items-start justify-between gap-3">
                          <div className="flex items-start gap-3 min-w-0">
                            {q.flagCode && /^[a-z]{2}$/.test(q.flagCode) && (
                              <span
                                className={`fi fi-${q.flagCode} w-10 h-7 rounded border border-slate-600 shrink-0 mt-1 bg-cover bg-center`}
                                title={`Flagge: ${q.flagCode}`}
                              />
                            )}
                            <div className="min-w-0">
                              <p className="text-xs text-slate-400 mb-0.5 tabular-nums">
                                {catName} · {q.points} Punkte
                              </p>
                              <p className="text-sm font-semibold text-white">{q.prompt}</p>
                              <p className="text-xs text-emerald-300 mt-1">
                                Antwort: {q.answer}
                                {q.acceptedAnswers.length > 1 && (
                                  <span className="text-slate-400">
                                    {' '}
                                    (+ {q.acceptedAnswers.filter((a) => a !== q.answer).join(', ')})
                                  </span>
                                )}
                              </p>
                            </div>
                          </div>
                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              onClick={() => startEditQuestion(q)}
                              className="p-1.5 rounded-lg text-slate-300 hover:text-white hover:bg-slate-800 cursor-pointer"
                              title="Bearbeiten"
                            >
                              <Pencil className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => void handleDeleteQuestion(q.id)}
                              className="p-1.5 rounded-lg text-rose-400 hover:bg-rose-950/60 cursor-pointer"
                              title="Löschen"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Moderation: Rooms */}
              {adminSub === 'rooms' && canRooms && (
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-sm font-bold text-white flex items-center gap-1.5">
                      <Globe2 className="w-4 h-4 text-sky-300" />
                      Aktive & gespeicherte Räume
                    </h3>
                    <button
                      type="button"
                      onClick={() => void loadAdminRooms()}
                      disabled={roomsLoading}
                      className="inline-flex items-center gap-1.5 text-xs text-sky-300 hover:text-sky-200 cursor-pointer disabled:opacity-50"
                    >
                      <RefreshCw className={`w-3.5 h-3.5 ${roomsLoading ? 'animate-spin' : ''}`} />
                      Aktualisieren
                    </button>
                  </div>
                  <p className="text-xs text-slate-400">
                    Alte inaktive und beendete Räume werden automatisch aus den öffentlichen Räumen ausgeblendet. Hier kannst du jeden Raum sofort beenden und dauerhaft löschen.
                  </p>
                  {roomsLoading ? (
                    <div className="py-8 text-center text-sm text-slate-400">Lade Räume…</div>
                  ) : adminRooms.length === 0 ? (
                    <div className="rounded-xl bg-[#060c1a] border border-slate-800 px-4 py-6 text-center text-sm text-slate-400">
                      Aktuell sind keine Räume gespeichert.
                    </div>
                  ) : (
                    <div className="space-y-2 max-h-[380px] overflow-y-auto pr-1">
                      {adminRooms.map((r) => {
                        const phaseLabel =
                          r.phase === 'lobby' ? 'Lobby' : r.phase === 'playing' ? 'Läuft' : 'Beendet';
                        const phaseCls =
                          r.phase === 'lobby'
                            ? 'bg-emerald-950/80 border-emerald-400/60 text-emerald-200'
                            : r.phase === 'playing'
                            ? 'bg-amber-950/80 border-amber-400/60 text-amber-200'
                            : 'bg-slate-900 border-slate-600 text-slate-300';
                        const isInactive = Date.now() - r.lastActivityMs > 5 * 60 * 1000;
                        const isDeleting = deletingRoomCode === r.code;
                        return (
                          <div
                            key={r.code}
                            className="rounded-xl bg-[#060c1a] border border-slate-800 px-3.5 py-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3"
                          >
                            <div className="flex items-center gap-3 min-w-0">
                              <PlayerAvatar src={r.hostAvatarUrl} name={r.hostName} size="sm" />
                              <div className="min-w-0 space-y-1">
                                <div className="flex items-center gap-1.5 flex-wrap">
                                  <span className="font-bold text-white text-sm truncate max-w-[160px]">
                                    {r.hostName}
                                  </span>
                                  <RoleBadgeIcon role={r.hostRole} size="xs" />
                                  <span className="font-mono text-xs text-sky-300 tracking-widest bg-sky-950/70 border border-sky-500/35 px-1.5 py-0.5 rounded">
                                    {r.code}
                                  </span>
                                </div>
                                <div className="flex items-center gap-1.5 flex-wrap text-xs">
                                  <span className={`px-2 py-0.5 rounded border font-semibold ${phaseCls}`}>
                                    {phaseLabel}
                                  </span>
                                  <span className="px-2 py-0.5 rounded bg-slate-900 border border-slate-700 text-slate-300">
                                    {r.isPublic ? 'Öffentlich' : 'Privat'}
                                  </span>
                                  <span className="px-2 py-0.5 rounded bg-slate-900 border border-slate-700 text-slate-300">
                                    {r.mode === 'team' ? 'Team' : 'FFA'}
                                  </span>
                                  <span className="text-slate-300 font-mono tabular-nums">
                                    {r.memberCount}/{r.maxMembers} Spieler ({r.connectedCount} online)
                                  </span>
                                  {isInactive && (
                                    <span className="px-2 py-0.5 rounded bg-slate-800 border border-slate-600 text-slate-400">
                                      Inaktiv
                                    </span>
                                  )}
                                </div>
                                <p className="text-[11px] text-slate-500 tabular-nums">
                                  Zuletzt aktiv: {formatDateTime(new Date(r.lastActivityMs).toISOString())}
                                </p>
                              </div>
                            </div>
                            <button
                              type="button"
                              disabled={isDeleting}
                              onClick={() =>
                                setPendingConfirm({
                                  title: `Raum ${r.code} beenden?`,
                                  description: `Der Raum von ${r.hostName} (${r.memberCount} Spieler) wird sofort beendet, dauerhaft gelöscht und aus den öffentlichen Räumen entfernt.`,
                                  confirmLabel: 'Beenden & löschen',
                                  onConfirm: () => {
                                    setPendingConfirm(null);
                                    void handleDeleteAdminRoom(r.code);
                                  },
                                })
                              }
                              className="shrink-0 inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl bg-rose-950/80 border border-rose-500/60 hover:bg-rose-900/80 hover:border-rose-400 text-rose-200 text-xs font-bold cursor-pointer disabled:opacity-50 min-h-[38px]"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                              <span>{isDeleting ? 'Lösche…' : 'Beenden & Löschen'}</span>
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}

              {/* Moderation: Audit Log */}
              {adminSub === 'audit' && (
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <h3 className="text-sm font-bold text-white flex items-center gap-1.5">
                      <ClipboardList className="w-4 h-4 text-sky-300" />
                      Moderations- & Admin-Protokoll
                    </h3>
                    <button
                      type="button"
                      onClick={() => void loadAuditLogs()}
                      className="text-xs text-sky-300 hover:text-sky-200 cursor-pointer"
                    >
                      Aktualisieren
                    </button>
                  </div>
                  {auditLoading ? (
                    <div className="py-8 text-center text-sm text-slate-400">Lade Protokoll…</div>
                  ) : auditLogs.length === 0 ? (
                    <div className="rounded-xl bg-[#060c1a] border border-slate-800 px-4 py-6 text-center text-sm text-slate-400">
                      Noch keine protokollierten Aktionen vorhanden.
                    </div>
                  ) : (
                    <div className="space-y-2 max-h-[380px] overflow-y-auto pr-1">
                      {auditLogs.map((entry) => (
                        <div
                          key={entry.id}
                          className="rounded-xl bg-[#060c1a] border border-slate-800 px-3.5 py-2.5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1.5 text-xs"
                        >
                          <div className="min-w-0 space-y-0.5">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="font-bold text-sky-300">
                                {AUDIT_ACTION_LABELS[entry.action] ?? entry.action}
                              </span>
                              <span className="text-slate-500">·</span>
                              <span className="font-semibold text-white truncate">
                                {entry.targetLabel}
                              </span>
                            </div>
                            <p className="text-slate-300 break-words">{entry.details}</p>
                            <div className="flex items-center gap-1.5 text-slate-400">
                              <span>von {entry.actorName}</span>
                              <RoleBadgeIcon role={entry.actorRole} size="xs" />
                            </div>
                          </div>
                          <span className="text-slate-500 tabular-nums shrink-0">
                            {formatDateTime(entry.createdAt)}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {pendingConfirm && (
        <ConfirmModal
          title={pendingConfirm.title}
          description={pendingConfirm.description}
          confirmLabel={pendingConfirm.confirmLabel}
          onConfirm={pendingConfirm.onConfirm}
          onCancel={() => setPendingConfirm(null)}
        />
      )}
    </div>
  );
}
