const BACKEND_BASE = (import.meta.env.VITE_BACKEND_URL ?? '').trim().replace(/\/$/, '');

export async function apiFetch<T>(
  url: string,
  options: RequestInit = {}
): Promise<{ ok: true; data: T } | { ok: false; status: number; error: string }> {
  try {
    const fullUrl = url.startsWith('http') ? url : `${BACKEND_BASE}${url}`;
    const res = await fetch(fullUrl, {
      ...options,
      credentials: 'include',
      headers: {
        'Content-Type': 'application/json',
        'X-Requested-With': 'QuizDuell',
        ...(options.headers ?? {}),
      },
    });
    const json = (await res.json().catch(() => ({}))) as Record<string, unknown>;
    if (!res.ok) {
      return {
        ok: false,
        status: res.status,
        error: typeof json.error === 'string' ? json.error : 'Etwas ist schiefgelaufen.',
      };
    }
    return { ok: true, data: json as T };
  } catch {
    return {
      ok: false,
      status: 0,
      error: 'Verbindung zum Server fehlgeschlagen.',
    };
  }
}
