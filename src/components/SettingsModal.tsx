import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  FolderPlus,
  Pencil,
  Plus,
  Shield,
  Trash2,
  User,
  Users,
  X,
} from 'lucide-react';
import {
  POINT_VALUES,
  type AvatarIconId,
  type CategoryRecord,
  type PointValue,
  type PublicUser,
  type QuestionRecord,
} from '../types';
import { apiFetch } from '../lib/api';
import { AVATAR_OPTIONS, PlayerAvatar } from '../lib/avatars';

interface SettingsModalProps {
  user: PublicUser;
  onClose: () => void;
  onUserUpdated: (user: PublicUser) => void;
}

export function SettingsModal({ user, onClose, onUserUpdated }: SettingsModalProps) {
  const [tab, setTab] = useState<'profile' | 'admin'>('profile');
  const [adminSub, setAdminSub] = useState<'accounts' | 'categories' | 'questions'>('questions');

  // Profile form state
  const [profileName, setProfileName] = useState(user.name);
  const [profileIcon, setProfileIcon] = useState<AvatarIconId>(user.avatarIcon ?? 'user');
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [profileMsg, setProfileMsg] = useState<{ text: string; tone: 'ok' | 'err' } | null>(null);
  const [savingProfile, setSavingProfile] = useState(false);

  // Admin data
  const [users, setUsers] = useState<PublicUser[]>([]);
  const [categories, setCategories] = useState<CategoryRecord[]>([]);
  const [questions, setQuestions] = useState<QuestionRecord[]>([]);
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

  // Account password reset
  const [resetUserId, setResetUserId] = useState<string | null>(null);
  const [resetPasswordVal, setResetPasswordVal] = useState('');

  const loadAdminOverview = useCallback(async () => {
    if (!user.isAdmin) return;
    setAdminError(null);
    const res = await apiFetch<{
      users: PublicUser[];
      categories: CategoryRecord[];
      questions: QuestionRecord[];
    }>('/api/admin/overview');
    if (!res.ok) {
      setAdminError(res.error);
      return;
    }
    setUsers(res.data.users);
    setCategories(res.data.categories);
    setQuestions(res.data.questions);
    setQCatId((prev) => prev || res.data.categories[0]?.id || '');
  }, [user.isAdmin]);

  useEffect(() => {
    if (tab === 'admin' && user.isAdmin) {
      void loadAdminOverview();
    }
  }, [tab, user.isAdmin, loadAdminOverview]);

  async function handleSaveProfile(e: FormEvent) {
    e.preventDefault();
    setProfileMsg(null);
    setSavingProfile(true);
    const payload: Record<string, string> = {
      name: profileName,
      avatarIcon: profileIcon,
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
  }

  function resetQuestionForm() {
    setQEditId(null);
    setQPoints(100);
    setQPrompt('');
    setQAnswer('');
    setQAccepted('');
  }

  async function handleSaveQuestion(e: FormEvent) {
    e.preventDefault();
    setAdminError(null);
    setAdminNotice(null);
    const body = {
      categoryId: qCatId,
      points: qPoints,
      prompt: qPrompt.trim(),
      answer: qAnswer.trim(),
      acceptedAnswers: qAccepted,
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

  async function handleToggleAdmin(target: PublicUser) {
    setAdminError(null);
    const res = await apiFetch<{ user: PublicUser }>(`/api/admin/users/${target.id}`, {
      method: 'PATCH',
      body: JSON.stringify({ isAdmin: !target.isAdmin }),
    });
    if (!res.ok) {
      setAdminError(res.error);
      return;
    }
    setAdminNotice(`${target.name} aktualisiert.`);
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
              {user.isAdmin && (
                <button
                  type="button"
                  onClick={() => setTab('admin')}
                  className={`px-3 py-1.5 rounded-md text-xs font-semibold flex items-center gap-1.5 cursor-pointer transition-colors ${
                    tab === 'admin' ? 'bg-[#b31234] text-white' : 'text-slate-400 hover:text-white'
                  }`}
                >
                  <Shield className="w-3.5 h-3.5" />
                  Admin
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
              <div className="flex items-center gap-4 p-3.5 rounded-xl bg-[#060c1a] border border-slate-800">
                <PlayerAvatar icon={profileIcon} size="lg" />
                <div className="min-w-0">
                  <p className="font-bold text-white text-base truncate">{profileName || user.name}</p>
                  <p className="text-xs sm:text-sm text-slate-400">
                    <span className="font-mono text-slate-200">@{user.username}</span>
                    {user.isAdmin ? ' · Admin' : ' · Spieler'}
                  </p>
                </div>
              </div>

              <div>
                <p className="text-sm font-medium text-slate-200 mb-2">
                  Profil-Icon wählen
                </p>
                <div className="grid grid-cols-4 sm:grid-cols-8 gap-2">
                  {AVATAR_OPTIONS.map((opt) => {
                    const Icon = opt.icon;
                    const active = profileIcon === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setProfileIcon(opt.id)}
                        title={opt.label}
                        aria-label={opt.label}
                        aria-pressed={active}
                        className={`flex flex-col items-center justify-center gap-1 p-2 rounded-xl border transition-all cursor-pointer min-h-[56px] ${
                          active
                            ? `${opt.bgClass} ring-2 ring-sky-300 scale-105 shadow-lg`
                            : 'bg-[#060c1a] border-slate-800 hover:border-slate-600'
                        }`}
                      >
                        <Icon className={`w-5 h-5 ${active ? opt.iconClass : 'text-slate-400'}`} />
                        <span className="text-[10px] leading-none text-slate-300 truncate max-w-full">
                          {opt.label}
                        </span>
                      </button>
                    );
                  })}
                </div>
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
                className="px-6 py-2.5 rounded-xl point-tile text-white font-bold text-sm cursor-pointer disabled:opacity-60"
              >
                {savingProfile ? 'Speichert…' : 'Änderungen speichern'}
              </button>
            </form>
          )}

          {tab === 'admin' && user.isAdmin && (
            <div className="space-y-5">
              {/* Sub tabs */}
              <div className="flex flex-wrap items-center gap-2">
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

              {/* Admin: Accounts */}
              {adminSub === 'accounts' && (
                <div className="divide-y divide-slate-800 border border-slate-800 rounded-xl bg-[#060c1a]">
                  {users.map((u) => (
                    <div key={u.id} className="p-4 flex flex-wrap items-center justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        <PlayerAvatar icon={u.avatarIcon} size="sm" />
                        <div className="min-w-0">
                          <p className="font-semibold text-white truncate">
                            {u.name}
                            {u.id === user.id ? ' (Du)' : ''}
                          </p>
                          <p className="text-xs text-slate-400 truncate">
                            @{u.username} · {u.isAdmin ? 'Admin' : 'Spieler'}
                          </p>
                        </div>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        {resetUserId === u.id ? (
                          <div className="flex items-center gap-1.5">
                            <input
                              type="password"
                              placeholder="Neues Passwort"
                              value={resetPasswordVal}
                              onChange={(e) => setResetPasswordVal(e.target.value)}
                              className="w-36 rounded-lg bg-[#0b162c] border border-slate-600 px-2.5 py-1.5 text-xs text-white"
                            />
                            <button
                              type="button"
                              onClick={() => handleResetUserPassword(u.id)}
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
                              Abbrechen
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setResetUserId(u.id)}
                            className="px-3 py-1.5 rounded-lg bg-[#0d1b34] border border-slate-700 text-xs text-slate-200 hover:border-sky-400 cursor-pointer"
                          >
                            Passwort
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => handleToggleAdmin(u)}
                          className="px-3 py-1.5 rounded-lg bg-[#0d1b34] border border-slate-700 text-xs text-slate-200 hover:border-amber-400 cursor-pointer"
                        >
                          {u.isAdmin ? 'Admin entziehen' : 'Zum Admin'}
                        </button>
                        {u.id !== user.id && (
                          <button
                            type="button"
                            onClick={() => handleDeleteUser(u.id)}
                            className="p-1.5 rounded-lg text-rose-400 hover:bg-rose-950/60 cursor-pointer"
                            title="Löschen"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {/* Admin: Categories */}
              {adminSub === 'categories' && (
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
                                onClick={() => handleRenameCategory(cat.id)}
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
                                  onClick={() => handleDeleteCategory(cat.id)}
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
              {adminSub === 'questions' && (
                <div className="space-y-5">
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
                              onClick={() => handleDeleteQuestion(q.id)}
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
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
