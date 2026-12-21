# Quizduell

Multiplayer-Quizspiel mit Accounts, 6-stelligem Raumcode, Buzzer-Steal, Team-vs-Team-Modus, Challenge-Joker und Admin-Verwaltung.

## Deployment per Link

### Empfohlen: Render oder Railway (Alles in einem Link)
Quizduell nutzt einen eigenen Node.js-Server mit **WebSockets (`/ws`)** für Echtzeit-Buzzer und Live-Räume. Diese Plattformen unterstützen WebSockets und den kompletten Server direkt:

1. Repo über den GitHub-Button nach GitHub syncen.
2. Auf **Render** (oder **Railway**) einen neuen **Web Service** mit diesem GitHub-Repo verbinden.
   - **Build Command:** `npm install && npm run build`
   - **Start Command:** `npm start`
   - **Environment Variable:** `NODE_ENV=production`
3. Nach dem Deploy ist Quizduell inklusive Accounts, Kategorien und Live-Multiplayer direkt über deinen Link erreichbar. *(Tipp: Für dauerhafte Speicherung der Datenbankdatei `data/quizduell-db.json` über Server-Neustarts hinweg eine Persistent Disk auf `/data` bzw. `data` einbinden.)*

### Frontend auf Vercel + Backend separat
Vercel Serverless unterstützt keine dauerhaften WebSocket-Verbindungen (`/ws`). Wenn du das Frontend auf **Vercel** hosten möchtest:

1. Backend zuerst z. B. auf Render/Railway deployen (`NODE_ENV=production`, `FRONTEND_ORIGIN=https://dein-projekt.vercel.app`).
2. Das GitHub-Repo auf **Vercel** importieren (`vercel.json` ist bereits konfiguriert).
3. In Vercel als Environment Variable `VITE_BACKEND_URL=https://dein-backend.onrender.com` setzen und neu deployen.

## Lokal starten

```bash
npm install
npm run dev
```

Die App läuft dann unter `http://localhost:3000`. Der allererste registrierte Account erhält automatisch Admin-Rechte.
