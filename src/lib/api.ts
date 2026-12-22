export async function apiFetch<T>(
  url: string,
  options: RequestInit = {}
): Promise<{ ok: true; data: T } | { ok: false; status: number; error: string; banned?: boolean }> {
  try {
    const res = await fetch(url, {
      ...options,
      credentials: 'include',
      headers: {
        'Content-Type': 'application/json',
        'X-Requested-With': 'QuizDuell',
        ...(options.headers ?? {}),
      },
    });
    const contentType = res.headers.get('content-type') ?? '';
    const isJson = contentType.includes('application/json');
    const json = isJson
      ? ((await res.json().catch(() => ({}))) as Record<string, unknown>)
      : ({} as Record<string, unknown>);
    if (!res.ok) {
      const serverMsg = typeof json.error === 'string' ? json.error : null;
      return {
        ok: false,
        status: res.status,
        error:
          serverMsg ??
          `Serverfehler (HTTP ${res.status}). Bitte prüfe die Vercel-Logs oder die Upstash-Verbindung.`,
        banned: json.banned === true,
      };
    }
    if (!isJson) {
      return {
        ok: false,
        status: res.status,
        error: 'API hat keine gültige Antwort geliefert. Bitte prüfe die Vercel-Konfiguration.',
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
