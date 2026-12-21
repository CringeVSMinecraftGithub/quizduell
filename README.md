# Quizduell

Multiplayer-Quizspiel mit Accounts, 6-stelligem Raumcode, Buzzer-Steal, Team-vs-Team-Modus, Challenge-Joker und Admin-Verwaltung – vollständig ausgelegt für **Vercel Serverless + Upstash Redis**.

## Auf Vercel deployen

1. Dieses Projekt nach **GitHub** syncen.
2. Auf **Vercel** ein neues Projekt aus dem GitHub-Repository importieren (Framework: **Vite**, Build Command: `npm run build`, Output Directory: `dist` – bereits in `vercel.json` hinterlegt).
3. In Vercel unter **Storage** eine **Upstash Redis**-Datenbank erstellen und mit diesem Projekt verbinden. Vercel setzt die benötigten Umgebungsvariablen (`KV_REST_API_URL`/`KV_REST_API_TOKEN` oder `UPSTASH_REDIS_REST_URL`/`UPSTASH_REDIS_REST_TOKEN`) automatisch.
4. Einmal **Redeploy** auslösen. Danach läuft Quizduell komplett inklusive Accounts, Admin-Bereich, Live-Räumen, Buzzer (atomares Redis-Lock) und Timern direkt unter deinem Vercel-Link.

Der allererste registrierte Account erhält automatisch Admin-Rechte. Danach verschwindet der Hinweis auf der Anmeldeseite automatisch. 8 deutsche Kategorien mit 32 Fragen werden beim ersten Zugriff automatisch in Redis angelegt.

## Lokal testen

```bash
npm install
npm run dev
```

Ohne gesetzte Upstash-Umgebungsvariablen nutzt der lokale Entwicklungsserver automatisch einen temporären Arbeitsspeicher-Fallback. Für dauerhafte lokale Speicherung kannst du `UPSTASH_REDIS_REST_URL` und `UPSTASH_REDIS_REST_TOKEN` in einer `.env`-Datei setzen.
