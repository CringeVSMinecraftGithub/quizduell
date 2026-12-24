// src/types.ts
var POINT_VALUES = [100, 200, 300, 500];
var USER_ROLES = ["founder", "manager", "admin", "moderator", "user"];
var REPORT_REASONS = ["Beleidigen", "Cheaten", "Trolling", "Sonstiges"];

// src/lib/roles.ts
var FOUNDER_USERNAME_LOWER = "beolerger";
var ROLE_RANK = {
  user: 0,
  moderator: 1,
  admin: 2,
  manager: 3,
  founder: 4
};
function isValidUserRole(val) {
  return typeof val === "string" && USER_ROLES.includes(val);
}
function resolveEffectiveRole(username, storedRole, legacyIsAdmin) {
  if (username.toLowerCase() === FOUNDER_USERNAME_LOWER) return "founder";
  if (isValidUserRole(storedRole) && storedRole !== "founder") return storedRole;
  if (legacyIsAdmin) return "manager";
  return "user";
}
function isStaffRole(role) {
  return role !== "user";
}
function canViewModeration(role) {
  return role === "founder" || role === "manager" || role === "admin" || role === "moderator";
}
function canManageAccounts(role) {
  return role === "founder" || role === "manager" || role === "admin";
}
function canManageContent(role) {
  return role === "founder" || role === "manager" || role === "admin";
}
function canAssignRoles(role) {
  return role === "founder" || role === "manager";
}
function canDeleteSanctions(role) {
  return role === "founder" || role === "manager";
}
function canManageRooms(role) {
  return role === "founder" || role === "manager" || role === "admin";
}
function getAssignableRoles(actorRole) {
  if (actorRole === "founder") return ["manager", "admin", "moderator", "user"];
  if (actorRole === "manager") return ["admin", "moderator", "user"];
  return [];
}
function canModerateTarget(actorRole, targetRole, targetUsername) {
  if (targetUsername.toLowerCase() === FOUNDER_USERNAME_LOWER || targetRole === "founder") {
    return false;
  }
  if (!canViewModeration(actorRole)) return false;
  return ROLE_RANK[actorRole] > ROLE_RANK[targetRole];
}

// lib/redis.ts
import { Redis } from "@upstash/redis";
var memStrings = /* @__PURE__ */ new Map();
var memHashes = /* @__PURE__ */ new Map();
function isExpired(entry) {
  return entry.expiresAt !== null && Date.now() >= entry.expiresAt;
}
var memoryStore = {
  async get(key) {
    const entry = memStrings.get(key);
    if (!entry) return null;
    if (isExpired(entry)) {
      memStrings.delete(key);
      return null;
    }
    return structuredClone(entry.value);
  },
  async set(key, value, opts) {
    const existing = memStrings.get(key);
    if (existing && isExpired(existing)) {
      memStrings.delete(key);
    }
    if (opts?.nx && memStrings.has(key)) {
      return null;
    }
    const expiresAt = opts?.ex ? Date.now() + opts.ex * 1e3 : null;
    memStrings.set(key, { value: structuredClone(value), expiresAt });
    return "OK";
  },
  async del(...keys) {
    let removed = 0;
    for (const k of keys) {
      if (memStrings.delete(k)) removed++;
      if (memHashes.delete(k)) removed++;
    }
    return removed;
  },
  async hget(key, field) {
    const h = memHashes.get(key);
    if (!h || !h.has(field)) return null;
    return structuredClone(h.get(field));
  },
  async hset(key, map) {
    let h = memHashes.get(key);
    if (!h) {
      h = /* @__PURE__ */ new Map();
      memHashes.set(key, h);
    }
    let added = 0;
    for (const [f, v] of Object.entries(map)) {
      if (!h.has(f)) added++;
      h.set(f, structuredClone(v));
    }
    return added;
  },
  async hdel(key, ...fields) {
    const h = memHashes.get(key);
    if (!h) return 0;
    let removed = 0;
    for (const f of fields) {
      if (h.delete(f)) removed++;
    }
    return removed;
  },
  async hgetall(key) {
    const h = memHashes.get(key);
    if (!h || h.size === 0) return null;
    const obj = {};
    for (const [f, v] of h.entries()) {
      obj[f] = structuredClone(v);
    }
    return obj;
  },
  async incr(key) {
    const existing = memStrings.get(key);
    if (existing && isExpired(existing)) {
      memStrings.delete(key);
    }
    const curr = memStrings.get(key);
    const next = curr && typeof curr.value === "number" ? curr.value + 1 : 1;
    memStrings.set(key, { value: next, expiresAt: curr?.expiresAt ?? null });
    return next;
  },
  async expire(key, seconds) {
    const entry = memStrings.get(key);
    if (!entry || isExpired(entry)) return 0;
    entry.expiresAt = Date.now() + seconds * 1e3;
    return 1;
  }
};
var cachedRedis = null;
var initialized = false;
var RedisNotConfiguredError = class extends Error {
  constructor() {
    super("Upstash Redis ist nicht konfiguriert. Bitte verbinde die Datenbank in Vercel unter Storage.");
    this.name = "RedisNotConfiguredError";
  }
};
function cleanEnv(raw) {
  return (raw ?? "").trim().replace(/^["']+|["']+$/g, "").trim();
}
function getStore() {
  if (initialized && cachedRedis) {
    return cachedRedis;
  }
  const url = cleanEnv(process.env.UPSTASH_REDIS_REST_URL) || cleanEnv(process.env.KV_REST_API_URL);
  const token = cleanEnv(process.env.UPSTASH_REDIS_REST_TOKEN) || cleanEnv(process.env.KV_REST_API_TOKEN);
  if (url && token) {
    const client = new Redis({ url, token });
    cachedRedis = {
      get: (key) => client.get(key),
      set: async (key, value, opts) => {
        if (opts?.ex && opts?.nx) {
          const res = await client.set(key, value, { ex: opts.ex, nx: true });
          return res === "OK" ? "OK" : null;
        }
        if (opts?.ex) {
          await client.set(key, value, { ex: opts.ex });
          return "OK";
        }
        if (opts?.nx) {
          const res = await client.set(key, value, { nx: true });
          return res === "OK" ? "OK" : null;
        }
        await client.set(key, value);
        return "OK";
      },
      del: (...keys) => keys.length > 0 ? client.del(...keys) : Promise.resolve(0),
      hget: (key, field) => client.hget(key, field),
      hset: (key, map) => client.hset(key, map),
      hdel: (key, ...fields) => fields.length > 0 ? client.hdel(key, ...fields) : Promise.resolve(0),
      hgetall: (key) => client.hgetall(key),
      incr: (key) => client.incr(key),
      expire: (key, seconds) => client.expire(key, seconds)
    };
    initialized = true;
    return cachedRedis;
  }
  if (process.env.VERCEL || process.env.NODE_ENV === "production") {
    throw new RedisNotConfiguredError();
  }
  cachedRedis = memoryStore;
  initialized = true;
  return cachedRedis;
}

// lib/seed.ts
var SEED_VERSION = "6";
var SEED_DATA = [
  {
    id: "cat_flaggen",
    name: "Flaggen erraten",
    questions: [
      // 100 PTS – Knifflig, aber nicht alltäglich (12 Flaggen)
      { points: 100, prompt: "Zu welchem Land geh\xF6rt diese Flagge?", flagCode: "bg", answer: "Bulgarien", acceptedAnswers: ["Bulgarien", "Bulgaria"] },
      { points: 100, prompt: "Zu welchem Land geh\xF6rt diese Flagge?", flagCode: "ro", answer: "Rum\xE4nien", acceptedAnswers: ["Rum\xE4nien", "Rumaenien", "Romania"] },
      { points: 100, prompt: "Zu welchem Land geh\xF6rt diese Flagge?", flagCode: "sk", answer: "Slowakei", acceptedAnswers: ["Slowakei", "Die Slowakei", "Slovakia"] },
      { points: 100, prompt: "Zu welchem Land geh\xF6rt diese Flagge?", flagCode: "si", answer: "Slowenien", acceptedAnswers: ["Slowenien", "Slovenia"] },
      { points: 100, prompt: "Zu welchem Land geh\xF6rt diese Flagge?", flagCode: "lt", answer: "Litauen", acceptedAnswers: ["Litauen", "Lithuania"] },
      { points: 100, prompt: "Zu welchem Land geh\xF6rt diese Flagge?", flagCode: "lv", answer: "Lettland", acceptedAnswers: ["Lettland", "Latvia"] },
      { points: 100, prompt: "Zu welchem Land geh\xF6rt diese Flagge?", flagCode: "co", answer: "Kolumbien", acceptedAnswers: ["Kolumbien", "Colombia"] },
      { points: 100, prompt: "Zu welchem Land geh\xF6rt diese Flagge?", flagCode: "uy", answer: "Uruguay", acceptedAnswers: ["Uruguay"] },
      { points: 100, prompt: "Zu welchem Land geh\xF6rt diese Flagge?", flagCode: "al", answer: "Albanien", acceptedAnswers: ["Albanien", "Albania"] },
      { points: 100, prompt: "Zu welchem Land geh\xF6rt diese Flagge?", flagCode: "cr", answer: "Costa Rica", acceptedAnswers: ["Costa Rica"] },
      { points: 100, prompt: "Zu welchem Land geh\xF6rt diese Flagge?", flagCode: "pa", answer: "Panama", acceptedAnswers: ["Panama"] },
      { points: 100, prompt: "Zu welchem Land geh\xF6rt diese Flagge?", flagCode: "gt", answer: "Guatemala", acceptedAnswers: ["Guatemala"] },
      // 200 PTS – Seltenere Länder & Verwechslungsgefahr (12 Flaggen)
      { points: 200, prompt: "Zu welchem Land geh\xF6rt diese Flagge?", flagCode: "ge", answer: "Georgien", acceptedAnswers: ["Georgien", "Georgia"] },
      { points: 200, prompt: "Zu welchem Land geh\xF6rt diese Flagge?", flagCode: "am", answer: "Armenien", acceptedAnswers: ["Armenien", "Armenia"] },
      { points: 200, prompt: "Zu welchem Land geh\xF6rt diese Flagge?", flagCode: "az", answer: "Aserbaidschan", acceptedAnswers: ["Aserbaidschan", "Azerbaijan"] },
      { points: 200, prompt: "Zu welchem Land geh\xF6rt diese Flagge?", flagCode: "md", answer: "Moldau", acceptedAnswers: ["Moldau", "Moldawien", "Republik Moldau", "Moldova"] },
      { points: 200, prompt: "Zu welchem Land geh\xF6rt diese Flagge?", flagCode: "mk", answer: "Nordmazedonien", acceptedAnswers: ["Nordmazedonien", "Mazedonien", "North Macedonia"] },
      { points: 200, prompt: "Zu welchem Land geh\xF6rt diese Flagge?", flagCode: "me", answer: "Montenegro", acceptedAnswers: ["Montenegro"] },
      { points: 200, prompt: "Zu welchem Land geh\xF6rt diese Flagge?", flagCode: "ba", answer: "Bosnien und Herzegowina", acceptedAnswers: ["Bosnien und Herzegowina", "Bosnien", "Bosnien-Herzegowina", "Bosnia"] },
      { points: 200, prompt: "Zu welchem Land geh\xF6rt diese Flagge?", flagCode: "ec", answer: "Ecuador", acceptedAnswers: ["Ecuador"] },
      { points: 200, prompt: "Zu welchem Land geh\xF6rt diese Flagge?", flagCode: "bo", answer: "Bolivien", acceptedAnswers: ["Bolivien", "Bolivia"] },
      { points: 200, prompt: "Zu welchem Land geh\xF6rt diese Flagge?", flagCode: "py", answer: "Paraguay", acceptedAnswers: ["Paraguay"] },
      { points: 200, prompt: "Zu welchem Land geh\xF6rt diese Flagge?", flagCode: "cy", answer: "Zypern", acceptedAnswers: ["Zypern", "Cyprus"] },
      { points: 200, prompt: "Zu welchem Land geh\xF6rt diese Flagge?", flagCode: "dj", answer: "Dschibuti", acceptedAnswers: ["Dschibuti", "Djibouti"] },
      // 300 PTS – Schwer & exotisch (12 Flaggen)
      { points: 300, prompt: "Zu welchem Land geh\xF6rt diese Flagge?", flagCode: "uz", answer: "Usbekistan", acceptedAnswers: ["Usbekistan", "Uzbekistan"] },
      { points: 300, prompt: "Zu welchem Land geh\xF6rt diese Flagge?", flagCode: "kg", answer: "Kirgisistan", acceptedAnswers: ["Kirgisistan", "Kirgistan", "Kyrgyzstan"] },
      { points: 300, prompt: "Zu welchem Land geh\xF6rt diese Flagge?", flagCode: "tj", answer: "Tadschikistan", acceptedAnswers: ["Tadschikistan", "Tajikistan"] },
      { points: 300, prompt: "Zu welchem Land geh\xF6rt diese Flagge?", flagCode: "mn", answer: "Mongolei", acceptedAnswers: ["Mongolei", "Mongolia"] },
      { points: 300, prompt: "Zu welchem Land geh\xF6rt diese Flagge?", flagCode: "kh", answer: "Kambodscha", acceptedAnswers: ["Kambodscha", "Cambodia"] },
      { points: 300, prompt: "Zu welchem Land geh\xF6rt diese Flagge?", flagCode: "la", answer: "Laos", acceptedAnswers: ["Laos"] },
      { points: 300, prompt: "Zu welchem Land geh\xF6rt diese Flagge?", flagCode: "mm", answer: "Myanmar", acceptedAnswers: ["Myanmar", "Birma", "Burma"] },
      { points: 300, prompt: "Zu welchem Land geh\xF6rt diese Flagge?", flagCode: "bn", answer: "Brunei", acceptedAnswers: ["Brunei", "Brunei Darussalam"] },
      { points: 300, prompt: "Zu welchem Land geh\xF6rt diese Flagge?", flagCode: "bw", answer: "Botswana", acceptedAnswers: ["Botswana", "Botsuana"] },
      { points: 300, prompt: "Zu welchem Land geh\xF6rt diese Flagge?", flagCode: "na", answer: "Namibia", acceptedAnswers: ["Namibia"] },
      { points: 300, prompt: "Zu welchem Land geh\xF6rt diese Flagge?", flagCode: "km", answer: "Komoren", acceptedAnswers: ["Komoren", "Die Komoren", "Comoros"] },
      { points: 300, prompt: "Zu welchem Land geh\xF6rt diese Flagge?", flagCode: "cv", answer: "Kap Verde", acceptedAnswers: ["Kap Verde", "Cabo Verde", "Cape Verde"] },
      // 500 PTS – Absolutes Experten-Niveau (12 sehr seltene Flaggen)
      { points: 500, prompt: "Zu welchem Land geh\xF6rt diese Flagge?", flagCode: "tm", answer: "Turkmenistan", acceptedAnswers: ["Turkmenistan"] },
      { points: 500, prompt: "Zu welchem Land geh\xF6rt diese Flagge?", flagCode: "tl", answer: "Osttimor", acceptedAnswers: ["Osttimor", "Timor-Leste", "East Timor"] },
      { points: 500, prompt: "Zu welchem Land geh\xF6rt diese Flagge?", flagCode: "sz", answer: "Eswatini", acceptedAnswers: ["Eswatini", "Swasiland", "Swaziland"] },
      { points: 500, prompt: "Zu welchem Land geh\xF6rt diese Flagge?", flagCode: "ls", answer: "Lesotho", acceptedAnswers: ["Lesotho"] },
      { points: 500, prompt: "Zu welchem Land geh\xF6rt diese Flagge?", flagCode: "sr", answer: "Suriname", acceptedAnswers: ["Suriname", "Surinam"] },
      { points: 500, prompt: "Zu welchem Land geh\xF6rt diese Flagge?", flagCode: "gy", answer: "Guyana", acceptedAnswers: ["Guyana"] },
      { points: 500, prompt: "Zu welchem Land geh\xF6rt diese Flagge?", flagCode: "bz", answer: "Belize", acceptedAnswers: ["Belize"] },
      { points: 500, prompt: "Zu welchem Land geh\xF6rt diese Flagge?", flagCode: "dm", answer: "Dominica", acceptedAnswers: ["Dominica"] },
      { points: 500, prompt: "Zu welchem Land geh\xF6rt diese Flagge?", flagCode: "lc", answer: "St. Lucia", acceptedAnswers: ["St. Lucia", "Saint Lucia", "Sankt Lucia"] },
      { points: 500, prompt: "Zu welchem Land geh\xF6rt diese Flagge?", flagCode: "pw", answer: "Palau", acceptedAnswers: ["Palau"] },
      { points: 500, prompt: "Zu welchem Land geh\xF6rt diese Flagge?", flagCode: "st", answer: "S\xE3o Tom\xE9 und Pr\xEDncipe", acceptedAnswers: ["S\xE3o Tom\xE9 und Pr\xEDncipe", "Sao Tome und Principe", "Sao Tome"] },
      { points: 500, prompt: "Zu welchem Land geh\xF6rt diese Flagge?", flagCode: "vu", answer: "Vanuatu", acceptedAnswers: ["Vanuatu"] }
    ]
  },
  {
    id: "cat_historische_krimis",
    name: "Historische Krimis",
    questions: [
      // 100 PTS – Bekannte Klassiker (Buch & Film/Serie)
      { points: 100, prompt: "Wie hei\xDFt der ber\xFChmte britische Meisterdetektiv aus der Londoner Baker Street 221B?", answer: "Sherlock Holmes", acceptedAnswers: ["Sherlock Holmes", "Holmes"] },
      { points: 100, prompt: "Welche britische Autorin schrieb \u201EMord im Orient-Express\u201C und \u201ETod auf dem Nil\u201C?", answer: "Agatha Christie", acceptedAnswers: ["Agatha Christie", "Christie"] },
      { points: 100, prompt: "In welcher deutschen Krimiserie ermittelt Gereon Rath im Berlin der sp\xE4ten 1920er-Jahre?", answer: "Babylon Berlin", acceptedAnswers: ["Babylon Berlin"] },
      { points: 100, prompt: "Wie hei\xDFt der belgische Meisterdetektiv mit gezwirbeltem Schnurrbart von Agatha Christie?", answer: "Hercule Poirot", acceptedAnswers: ["Hercule Poirot", "Poirot"] },
      { points: 100, prompt: "In welchem historischen Kriminalroman von Umberto Eco geschehen r\xE4tselhafte Morde in einem mittelalterlichen Kloster?", answer: "Der Name der Rose", acceptedAnswers: ["Der Name der Rose", "Name der Rose"] },
      { points: 100, prompt: "Welche erfolgreiche britische Gangster- und Krimiserie spielt in Birmingham nach dem Ersten Weltkrieg?", answer: "Peaky Blinders", acceptedAnswers: ["Peaky Blinders"] },
      // 200 PTS – Mittelschwer (Romane & Klassiker)
      { points: 200, prompt: "Wie hei\xDFt der ber\xFChmte Sherlock-Holmes-Roman \xFCber einen unheimlichen Geisterhund im Dartmoor?", answer: "Der Hund von Baskerville", acceptedAnswers: ["Der Hund von Baskerville", "Der Hund der Baskervilles", "Hund von Baskerville"] },
      { points: 200, prompt: "Wie hei\xDFt die scharfsinnige \xE4ltere Hobby-Ermittlerin aus dem Dorf St. Mary Mead von Agatha Christie?", answer: "Miss Marple", acceptedAnswers: ["Miss Marple", "Jane Marple", "Marple"] },
      { points: 200, prompt: "Welcher deutsche Autor verfasste die Gereon-Rath-Romane, die als Vorlage f\xFCr \u201EBabylon Berlin\u201C dienen?", answer: "Volker Kutscher", acceptedAnswers: ["Volker Kutscher", "Kutscher"] },
      { points: 200, prompt: "Wie hei\xDFt der historische Roman von Patrick S\xFCskind \xFCber den M\xF6rder Jean-Baptiste Grenouille im Paris des 18. Jahrhunderts?", answer: "Das Parfum", acceptedAnswers: ["Das Parfum", "Parfum"] },
      { points: 200, prompt: "Wie nennt man den ber\xFCchtigten, nie gefassten Serienm\xF6rder aus dem Londoner Stadtteil Whitechapel im Jahr 1888?", answer: "Jack the Ripper", acceptedAnswers: ["Jack the Ripper"] },
      { points: 200, prompt: "Wie hei\xDFt Fritz Langs ber\xFChmter deutscher Krimi-Klassiker aus dem Jahr 1931 mit Peter Lorre?", answer: "M \u2013 Eine Stadt sucht einen M\xF6rder", acceptedAnswers: ["M \u2013 Eine Stadt sucht einen M\xF6rder", "M - Eine Stadt sucht einen M\xF6rder", "Eine Stadt sucht einen M\xF6rder", "M"] },
      // 300 PTS – Anspruchsvolle Literatur & Filmgeschichte
      { points: 300, prompt: "Wie hei\xDFt der scharfsinnige Franziskanerm\xF6nch, der in \u201EDer Name der Rose\u201C die Mordserie aufkl\xE4rt?", answer: "William von Baskerville", acceptedAnswers: ["William von Baskerville", "Bruder William", "William"] },
      { points: 300, prompt: "Welche Kurzgeschichte von Edgar Allan Poe aus dem Jahr 1841 gilt als erste moderne Detektivgeschichte der Welt?", answer: "Die Morde in der Rue Morgue", acceptedAnswers: ["Die Morde in der Rue Morgue", "Der Doppelmord in der Rue Morgue", "Rue Morgue"] },
      { points: 300, prompt: "Wie hei\xDFt der ber\xFChmte Film-Noir-Klassiker aus dem Nachkriegs-Wien von 1949 mit Orson Welles als Harry Lime?", answer: "Der dritte Mann", acceptedAnswers: ["Der dritte Mann", "The Third Man"] },
      { points: 300, prompt: "Wie hei\xDFt Roman Pola\u0144skis legend\xE4rer Neo-Noir-Krimi von 1974 \xFCber einen Wasserskandal im Los Angeles der 1930er-Jahre?", answer: "Chinatown", acceptedAnswers: ["Chinatown"] },
      { points: 300, prompt: "Wie hei\xDFt der hartgesottene Privatdetektiv in Dashiell Hammetts Roman \u201EDer Malteser Falke\u201C?", answer: "Sam Spade", acceptedAnswers: ["Sam Spade", "Spade"] },
      { points: 300, prompt: "Wie hei\xDFt der ber\xFChmte zynische Privatdetektiv des Autors Raymond Chandler (z. B. in \u201EDer gro\xDFe Schlaf\u201C)?", answer: "Philip Marlowe", acceptedAnswers: ["Philip Marlowe", "Marlowe"] },
      // 500 PTS – Expertenwissen
      { points: 500, prompt: "Wie hei\xDFt der blinde ehemalige Bibliothekar, der in \u201EDer Name der Rose\u201C das vergiftete Buch versteckt?", answer: "Jorge von Burgos", acceptedAnswers: ["Jorge von Burgos", "Jorge"] },
      { points: 500, prompt: "Wie hei\xDFt der Pariser Privatdetektiv von Edgar Allan Poe, der als Urvater aller literarischen Ermittler gilt?", answer: "Auguste Dupin", acceptedAnswers: ["Auguste Dupin", "C. Auguste Dupin", "Dupin"] },
      { points: 500, prompt: "Wie hei\xDFt der mittelalterliche Benediktinerm\xF6nch und Hobbydetektiv in den historischen Krimis von Ellis Peters?", answer: "Bruder Cadfael", acceptedAnswers: ["Bruder Cadfael", "Cadfael"] },
      { points: 500, prompt: "Wie hei\xDFt Fritz Langs ber\xFChmter Stummfilm-Krimi aus dem Jahr 1922 um einen genialen Verbrecher und Hypnotiseur?", answer: "Dr. Mabuse, der Spieler", acceptedAnswers: ["Dr. Mabuse, der Spieler", "Dr. Mabuse", "Doktor Mabuse"] },
      { points: 500, prompt: "Welcher Regisseur inszenierte 1941 den Film-Noir-Klassiker \u201EDie Spur des Falken\u201C mit Humphrey Bogart?", answer: "John Huston", acceptedAnswers: ["John Huston", "Huston"] },
      { points: 500, prompt: "Welcher Schweizer Schriftsteller verfasste 1958 das Drehbuch zum Krimi-Klassiker \u201EEs geschah am hellichten Tag\u201C?", answer: "Friedrich D\xFCrrenmatt", acceptedAnswers: ["Friedrich D\xFCrrenmatt", "D\xFCrrenmatt", "Duerrenmatt"] }
    ]
  },
  {
    id: "cat_personen",
    name: "Wer ist diese Person?",
    questions: [
      // 100 PTS – Weltstars (sofort erkennbar, geprüfte Porträts)
      { points: 100, prompt: "Wer ist diese Person?", imageUrl: "https://thumb.wikimedia.org/wikipedia/commons/thumb/8/8c/Cristiano_Ronaldo_2018.jpg/500px-Cristiano_Ronaldo_2018.jpg", answer: "Cristiano Ronaldo", acceptedAnswers: ["Cristiano Ronaldo", "Ronaldo", "CR7"] },
      { points: 100, prompt: "Wer ist diese Person?", imageUrl: "https://thumb.wikimedia.org/wikipedia/commons/thumb/c/ce/Lionel-Messi-Argentina-2022-FIFA-World-Cup.jpg/500px-Lionel-Messi-Argentina-2022-FIFA-World-Cup.jpg", answer: "Lionel Messi", acceptedAnswers: ["Lionel Messi", "Messi"] },
      { points: 100, prompt: "Wer ist diese Person?", imageUrl: "https://thumb.wikimedia.org/wikipedia/commons/thumb/c/c6/Taylor_Swift_2019_by_Glenn_Francis_(cropped).jpg/500px-Taylor_Swift_2019_by_Glenn_Francis_(cropped).jpg", answer: "Taylor Swift", acceptedAnswers: ["Taylor Swift", "Swift"] },
      { points: 100, prompt: "Wer ist diese Person?", imageUrl: "https://thumb.wikimedia.org/wikipedia/commons/thumb/3/3f/Albert_Einstein_1921_by_F_Schmutzer.jpg/500px-Albert_Einstein_1921_by_F_Schmutzer.jpg", answer: "Albert Einstein", acceptedAnswers: ["Albert Einstein", "Einstein"] },
      { points: 100, prompt: "Wer ist diese Person?", imageUrl: "https://thumb.wikimedia.org/wikipedia/commons/thumb/4/46/Leonardo_Dicaprio_Cannes_2019.jpg/500px-Leonardo_Dicaprio_Cannes_2019.jpg", answer: "Leonardo DiCaprio", acceptedAnswers: ["Leonardo DiCaprio", "DiCaprio"] },
      { points: 100, prompt: "Wer ist diese Person?", imageUrl: "https://thumb.wikimedia.org/wikipedia/commons/thumb/a/a8/Angela_Merkel_2019_(cropped).jpg/500px-Angela_Merkel_2019_(cropped).jpg", answer: "Angela Merkel", acceptedAnswers: ["Angela Merkel", "Merkel"] },
      // 200 PTS – Sehr bekannt
      { points: 200, prompt: "Wer ist diese Person?", imageUrl: "https://thumb.wikimedia.org/wikipedia/commons/thumb/5/59/Keanu_Reeves_2019_(cropped).jpg/500px-Keanu_Reeves_2019_(cropped).jpg", answer: "Keanu Reeves", acceptedAnswers: ["Keanu Reeves", "Reeves"] },
      { points: 200, prompt: "Wer ist diese Person?", imageUrl: "https://thumb.wikimedia.org/wikipedia/commons/thumb/c/cc/Thomas_M%C3%BCller_2022_(cropped).jpg/500px-Thomas_M%C3%BCller_2022_(cropped).jpg", answer: "Thomas M\xFCller", acceptedAnswers: ["Thomas M\xFCller", "Thomas Mueller", "M\xFCller", "Mueller"] },
      { points: 200, prompt: "Wer ist diese Person?", imageUrl: "https://thumb.wikimedia.org/wikipedia/commons/thumb/a/a7/Brad_Pitt_2019_by_Glenn_Francis_(cropped).jpg/500px-Brad_Pitt_2019_by_Glenn_Francis_(cropped).jpg", answer: "Brad Pitt", acceptedAnswers: ["Brad Pitt", "Pitt"] },
      { points: 200, prompt: "Wer ist diese Person?", imageUrl: "https://thumb.wikimedia.org/wikipedia/commons/thumb/8/81/Eminem_-_Concert_for_Valor_in_Washington%2C_D.C._Nov._11%2C_2014_%282%29_%28cropped%29.jpg/500px-Eminem_-_Concert_for_Valor_in_Washington%2C_D.C._Nov._11%2C_2014_%282%29_%28cropped%29.jpg", answer: "Eminem", acceptedAnswers: ["Eminem", "Marshall Mathers", "Slim Shady"] },
      { points: 200, prompt: "Wer ist diese Person?", imageUrl: "https://thumb.wikimedia.org/wikipedia/commons/thumb/4/4d/Beyonce_cropped.jpg/500px-Beyonce_cropped.jpg", answer: "Beyonc\xE9", acceptedAnswers: ["Beyonc\xE9", "Beyonce", "Beyonc\xE9 Knowles"] },
      { points: 200, prompt: "Wer ist diese Person?", imageUrl: "https://thumb.wikimedia.org/wikipedia/commons/thumb/3/3c/Rihanna_Met_Gala_2014.jpg/500px-Rihanna_Met_Gala_2014.jpg", answer: "Rihanna", acceptedAnswers: ["Rihanna"] },
      // 300 PTS – Bekannt, etwas kniffliger
      { points: 300, prompt: "Wer ist diese Person?", imageUrl: "https://thumb.wikimedia.org/wikipedia/commons/thumb/e/e5/Kylian_Mbapp%C3%A9_2018.jpg/500px-Kylian_Mbapp%C3%A9_2018.jpg", answer: "Kylian Mbapp\xE9", acceptedAnswers: ["Kylian Mbapp\xE9", "Kylian Mbappe", "Mbapp\xE9", "Mbappe"] },
      { points: 300, prompt: "Wer ist diese Person?", imageUrl: "https://thumb.wikimedia.org/wikipedia/commons/thumb/7/7f/Emma_Watson_2013.jpg/500px-Emma_Watson_2013.jpg", answer: "Emma Watson", acceptedAnswers: ["Emma Watson", "Watson"] },
      { points: 300, prompt: "Wer ist diese Person?", imageUrl: "https://thumb.wikimedia.org/wikipedia/commons/thumb/c/c1/Ed_Sheeran-6886_%28cropped%29.jpg/500px-Ed_Sheeran-6886_%28cropped%29.jpg", answer: "Ed Sheeran", acceptedAnswers: ["Ed Sheeran", "Sheeran"] },
      { points: 300, prompt: "Wer ist diese Person?", imageUrl: "https://thumb.wikimedia.org/wikipedia/commons/thumb/f/fe/J%C3%BCrgen_Klopp.jpg/500px-J%C3%BCrgen_Klopp.jpg", answer: "J\xFCrgen Klopp", acceptedAnswers: ["J\xFCrgen Klopp", "Juergen Klopp", "Klopp"] },
      { points: 300, prompt: "Wer ist diese Person?", imageUrl: "https://thumb.wikimedia.org/wikipedia/commons/thumb/e/e6/Manuel_Neuer_2012_(cropped).jpg/500px-Manuel_Neuer_2012_(cropped).jpg", answer: "Manuel Neuer", acceptedAnswers: ["Manuel Neuer", "Neuer"] },
      { points: 300, prompt: "Wer ist diese Person?", imageUrl: "https://thumb.wikimedia.org/wikipedia/commons/thumb/2/23/Robert_Downey_Jr._2014_Comic-Con.jpg/500px-Robert_Downey_Jr._2014_Comic-Con.jpg", answer: "Robert Downey Jr.", acceptedAnswers: ["Robert Downey Jr.", "Robert Downey Jr", "Robert Downey", "RDJ"] },
      // 500 PTS – Kenner & historische Persönlichkeiten
      { points: 500, prompt: "Wer ist diese Person?", imageUrl: "https://thumb.wikimedia.org/wikipedia/commons/thumb/7/79/Tesla_circa_1890.jpeg/500px-Tesla_circa_1890.jpeg", answer: "Nikola Tesla", acceptedAnswers: ["Nikola Tesla", "Tesla"] },
      { points: 500, prompt: "Wer ist diese Person?", imageUrl: "https://thumb.wikimedia.org/wikipedia/commons/thumb/c/c8/Marie_Curie_c._1920s.jpg/500px-Marie_Curie_c._1920s.jpg", answer: "Marie Curie", acceptedAnswers: ["Marie Curie", "Curie"] },
      { points: 500, prompt: "Wer ist diese Person?", imageUrl: "https://thumb.wikimedia.org/wikipedia/commons/thumb/8/87/Ada_Lovelace.jpg/500px-Ada_Lovelace.jpg", answer: "Ada Lovelace", acceptedAnswers: ["Ada Lovelace", "Lovelace"] },
      { points: 500, prompt: "Wer ist diese Person?", imageUrl: "https://thumb.wikimedia.org/wikipedia/commons/thumb/7/75/Cillian_Murphy-2014.jpg/500px-Cillian_Murphy-2014.jpg", answer: "Cillian Murphy", acceptedAnswers: ["Cillian Murphy", "Murphy"] },
      { points: 500, prompt: "Wer ist diese Person?", imageUrl: "https://thumb.wikimedia.org/wikipedia/commons/thumb/3/39/Billie_Eilish_2019_by_Glenn_Francis.jpg/500px-Billie_Eilish_2019_by_Glenn_Francis.jpg", answer: "Billie Eilish", acceptedAnswers: ["Billie Eilish", "Eilish"] }
    ]
  },
  {
    id: "cat_abkuerzungen",
    name: "Abk\xFCrzungen",
    questions: [
      // 100 PTS – Alltag
      { points: 100, prompt: "Wof\xFCr steht die Abk\xFCrzung \u201Ez. B.\u201C?", answer: "zum Beispiel", acceptedAnswers: ["zum Beispiel", "z.b."] },
      { points: 100, prompt: "Wof\xFCr steht die Abk\xFCrzung \u201Eusw.\u201C?", answer: "und so weiter", acceptedAnswers: ["und so weiter"] },
      { points: 100, prompt: "Wof\xFCr steht die Abk\xFCrzung \u201Eca.\u201C?", answer: "circa", acceptedAnswers: ["circa", "zirka", "ungef\xE4hr"] },
      { points: 100, prompt: "Wof\xFCr steht die Abk\xFCrzung \u201Evgl.\u201C?", answer: "vergleiche", acceptedAnswers: ["vergleiche"] },
      { points: 100, prompt: "Wof\xFCr steht \u201Ed. h.\u201C?", answer: "das hei\xDFt", acceptedAnswers: ["das hei\xDFt", "das heisst", "das heist"] },
      { points: 100, prompt: "Wof\xFCr steht \u201Ebzw.\u201C?", answer: "beziehungsweise", acceptedAnswers: ["beziehungsweise"] },
      // 200 PTS – Geläufig
      { points: 200, prompt: "Wof\xFCr steht die Abk\xFCrzung \u201Einkl.\u201C?", answer: "inklusive", acceptedAnswers: ["inklusive", "einschlie\xDFlich"] },
      { points: 200, prompt: "Wof\xFCr steht \u201EPKW\u201C?", answer: "Personenkraftwagen", acceptedAnswers: ["Personenkraftwagen"] },
      { points: 200, prompt: "Wof\xFCr steht die Abk\xFCrzung \u201EAGB\u201C?", answer: "Allgemeine Gesch\xE4ftsbedingungen", acceptedAnswers: ["Allgemeine Gesch\xE4ftsbedingungen", "Allgemeine Geschaeftsbedingungen"] },
      { points: 200, prompt: "Wof\xFCr steht \u201EPDF\u201C bei Dokumenten?", answer: "Portable Document Format", acceptedAnswers: ["Portable Document Format"] },
      { points: 200, prompt: "Wof\xFCr steht \u201EPIN\u201C bei einer Bankkarte?", answer: "Personal Identification Number", acceptedAnswers: ["Personal Identification Number", "Pers\xF6nliche Identifikationsnummer", "Persoenliche Identifikationsnummer"] },
      { points: 200, prompt: "Wof\xFCr steht \u201EUSB\u201C?", answer: "Universal Serial Bus", acceptedAnswers: ["Universal Serial Bus"] },
      // 300 PTS – Mittel bis schwer
      { points: 300, prompt: "Wof\xFCr steht die Abk\xFCrzung \u201EFAQ\u201C im Internet?", answer: "Frequently Asked Questions", acceptedAnswers: ["Frequently Asked Questions", "H\xE4ufig gestellte Fragen", "Haeufig gestellte Fragen"] },
      { points: 300, prompt: "Wof\xFCr steht \u201EWLAN\u201C?", answer: "Wireless Local Area Network", acceptedAnswers: ["Wireless Local Area Network", "Drahtloses lokales Netzwerk"] },
      { points: 300, prompt: "Wof\xFCr steht \u201EGPS\u201C?", answer: "Global Positioning System", acceptedAnswers: ["Global Positioning System"] },
      { points: 300, prompt: "Wof\xFCr steht die Abk\xFCrzung \u201Eu. a. m.\u201C?", answer: "und anderes mehr", acceptedAnswers: ["und anderes mehr", "und \xE4hnliches mehr"] },
      { points: 300, prompt: "Wof\xFCr steht die Abk\xFCrzung \u201Eo. \xC4.\u201C?", answer: "oder \xC4hnliches", acceptedAnswers: ["oder \xC4hnliches", "oder Aehnliches", "oder \xE4hnliches"] },
      { points: 300, prompt: "Wof\xFCr steht \u201ENATO\u201C auf Deutsch oder Englisch?", answer: "North Atlantic Treaty Organization", acceptedAnswers: ["North Atlantic Treaty Organization", "Nordatlantikpakt", "Organisation des Nordatlantikvertrags"] },
      // 500 PTS – Lateinisch & Experten
      { points: 500, prompt: "Wof\xFCr steht die mathematisch-lateinische Abk\xFCrzung \u201Eq. e. d.\u201C (ausgeschrieben)?", answer: "quod erat demonstrandum", acceptedAnswers: ["quod erat demonstrandum", "was zu beweisen war"] },
      { points: 500, prompt: "Wof\xFCr steht die akademische Zeitangabe \u201Ec. t.\u201C bei Vorlesungen?", answer: "cum tempore", acceptedAnswers: ["cum tempore", "mit akademischem Viertel"] },
      { points: 500, prompt: "Wof\xFCr steht die lateinische Abk\xFCrzung \u201Ei. e.\u201C (ausgeschrieben)?", answer: "id est", acceptedAnswers: ["id est", "das hei\xDFt", "das ist"] },
      { points: 500, prompt: "Wof\xFCr steht die Abk\xFCrzung \u201EN. N.\u201C in Programmen oder Verzeichnissen?", answer: "nomen nescio", acceptedAnswers: ["nomen nescio", "nomen nominandum", "Name unbekannt"] },
      { points: 500, prompt: "Wof\xFCr steht der Zusatz \u201Ea. D.\u201C bei ehemaligen Beamten oder Offizieren?", answer: "au\xDFer Dienst", acceptedAnswers: ["au\xDFer Dienst", "ausser Dienst"] },
      { points: 500, prompt: "Wof\xFCr steht die Abk\xFCrzung \u201Em. W.\u201C im Schriftdeutsch?", answer: "meines Wissens", acceptedAnswers: ["meines Wissens"] }
    ]
  },
  {
    id: "cat_geografie",
    name: "Geografie",
    questions: [
      // 100 PTS
      { points: 100, prompt: "Wie hei\xDFt die Hauptstadt von Frankreich?", answer: "Paris", acceptedAnswers: ["Paris"] },
      { points: 100, prompt: "Auf welchem Kontinent liegt Brasilien?", answer: "S\xFCdamerika", acceptedAnswers: ["S\xFCdamerika", "Suedamerika"] },
      { points: 100, prompt: "Welcher ist der gr\xF6\xDFte Ozean der Erde?", answer: "Pazifik", acceptedAnswers: ["Pazifik", "Pazifischer Ozean", "Stiller Ozean"] },
      { points: 100, prompt: "Welcher Fluss flie\xDFt durch London?", answer: "Themse", acceptedAnswers: ["Themse", "Thames", "Die Themse"] },
      { points: 100, prompt: "Auf welchem Kontinent liegt \xC4gypten gr\xF6\xDFtenteils?", answer: "Afrika", acceptedAnswers: ["Afrika"] },
      { points: 100, prompt: "Wie hei\xDFt der h\xF6chste Berg Deutschlands?", answer: "Zugspitze", acceptedAnswers: ["Zugspitze", "Die Zugspitze"] },
      // 200 PTS
      { points: 200, prompt: "Welcher Fluss flie\xDFt direkt durch Wien, Budapest und Belgrad?", answer: "Donau", acceptedAnswers: ["Donau", "Die Donau"] },
      { points: 200, prompt: "Wie hei\xDFt die gr\xF6\xDFte Insel der Welt?", answer: "Gr\xF6nland", acceptedAnswers: ["Gr\xF6nland", "Groenland", "Greenland"] },
      { points: 200, prompt: "Welches Gebirge liegt zwischen Frankreich und Spanien?", answer: "Pyren\xE4en", acceptedAnswers: ["Pyren\xE4en", "Pyrenaeen", "Die Pyren\xE4en"] },
      { points: 200, prompt: "Welche W\xFCste ist die gr\xF6\xDFte hei\xDFe W\xFCste der Erde?", answer: "Sahara", acceptedAnswers: ["Sahara", "Die Sahara"] },
      { points: 200, prompt: "Welches Meer liegt zwischen Europa und Afrika?", answer: "Mittelmeer", acceptedAnswers: ["Mittelmeer", "Das Mittelmeer"] },
      { points: 200, prompt: "Welcher Fluss m\xFCndet bei Hamburg in die Nordsee?", answer: "Elbe", acceptedAnswers: ["Elbe", "Die Elbe"] },
      // 300 PTS
      { points: 300, prompt: "Wie hei\xDFt die Hauptstadt von Australien?", answer: "Canberra", acceptedAnswers: ["Canberra"] },
      { points: 300, prompt: "In welchem Land liegt die antike Felsenstadt Petra?", answer: "Jordanien", acceptedAnswers: ["Jordanien"] },
      { points: 300, prompt: "Welches Land besitzt die l\xE4ngste K\xFCstenlinie der Welt?", answer: "Kanada", acceptedAnswers: ["Kanada", "Canada"] },
      { points: 300, prompt: "Welche Meerenge trennt Spanien von Marokko?", answer: "Stra\xDFe von Gibraltar", acceptedAnswers: ["Stra\xDFe von Gibraltar", "Strasse von Gibraltar", "Gibraltar"] },
      { points: 300, prompt: "Wie hei\xDFt der tiefste bekannte See der Welt?", answer: "Baikalsee", acceptedAnswers: ["Baikalsee", "Baikal"] },
      { points: 300, prompt: "Wie hei\xDFt der tiefste Punkt der Ozeane im Westpazifik?", answer: "Marianengraben", acceptedAnswers: ["Marianengraben", "Challengertief"] },
      // 500 PTS
      { points: 500, prompt: "Wie hei\xDFt das gr\xF6\xDFte Binnenland der Erde ohne Zugang zu einem Weltmeer?", answer: "Kasachstan", acceptedAnswers: ["Kasachstan", "Kazakhstan"] },
      { points: 500, prompt: "Welcher Fluss bildet einen Gro\xDFteil der Grenze zwischen den USA und Mexiko?", answer: "Rio Grande", acceptedAnswers: ["Rio Grande", "R\xEDo Bravo"] },
      { points: 500, prompt: "Wie hei\xDFt die Meerenge zwischen Russland und Alaska?", answer: "Beringstra\xDFe", acceptedAnswers: ["Beringstra\xDFe", "Beringstrasse", "Bering Strait"] },
      { points: 500, prompt: "Welcher afrikanische Staat liegt vollst\xE4ndig als Enklave innerhalb S\xFCdafrikas?", answer: "Lesotho", acceptedAnswers: ["Lesotho"] },
      { points: 500, prompt: "Wie hei\xDFt der h\xF6chste Wasserfall der Welt in Venezuela?", answer: "Salto \xC1ngel", acceptedAnswers: ["Salto \xC1ngel", "Salto Angel", "Angel Falls"] },
      { points: 500, prompt: "Welche W\xFCste im Norden Chiles gilt als die trockenste nicht-polare W\xFCste der Erde?", answer: "Atacama", acceptedAnswers: ["Atacama", "Atacama-W\xFCste", "Atacamaw\xFCste"] }
    ]
  },
  {
    id: "cat_film_serien",
    name: "Film & Serien",
    questions: [
      // 100 PTS
      { points: 100, prompt: "Wie hei\xDFt der Zauberlehrling mit der Blitz-Narbe auf der Stirn?", answer: "Harry Potter", acceptedAnswers: ["Harry Potter", "Potter"] },
      { points: 100, prompt: "Wie hei\xDFt der Cowboy aus \u201EToy Story\u201C?", answer: "Woody", acceptedAnswers: ["Woody", "Sheriff Woody"] },
      { points: 100, prompt: "Wie hei\xDFt der kleine Clownfisch, der in einem Disney-Pixar-Film gesucht wird?", answer: "Nemo", acceptedAnswers: ["Nemo"] },
      { points: 100, prompt: "Welcher Superheld schwingt an Spinnennetzen durch New York?", answer: "Spider-Man", acceptedAnswers: ["Spider-Man", "Spiderman", "Peter Parker"] },
      { points: 100, prompt: "Wie hei\xDFt der gr\xFCne Oger aus der bekannten DreamWorks-Filmreihe?", answer: "Shrek", acceptedAnswers: ["Shrek"] },
      { points: 100, prompt: "Wie hei\xDFt der L\xF6wenjunge aus \u201EDer K\xF6nig der L\xF6wen\u201C?", answer: "Simba", acceptedAnswers: ["Simba"] },
      // 200 PTS
      { points: 200, prompt: "In welcher fiktiven Stadt lebt die gelbe Familie Simpson?", answer: "Springfield", acceptedAnswers: ["Springfield"] },
      { points: 200, prompt: "Wie hei\xDFt die Heimatwelt der blauen Na\u2019vi in \u201EAvatar\u201C?", answer: "Pandora", acceptedAnswers: ["Pandora"] },
      { points: 200, prompt: "Wie hei\xDFt der sprechende Schneemann aus \u201EDie Eisk\xF6nigin\u201C?", answer: "Olaf", acceptedAnswers: ["Olaf"] },
      { points: 200, prompt: "Welche Netflix-Serie dreht sich um ein rotes Masken-Team bei einem \xDCberfall auf die spanische Banknotendruckerei?", answer: "Haus des Geldes", acceptedAnswers: ["Haus des Geldes", "La Casa de Papel", "Money Heist"] },
      { points: 200, prompt: "Wie hei\xDFt der verr\xFCckte Piratenkapit\xE4n aus \u201EFluch der Karibik\u201C?", answer: "Jack Sparrow", acceptedAnswers: ["Jack Sparrow", "Captain Jack Sparrow"] },
      { points: 200, prompt: "In welcher Serie verschwinden Kinder im fiktiven Ort Hawkins?", answer: "Stranger Things", acceptedAnswers: ["Stranger Things"] },
      // 300 PTS
      { points: 300, prompt: "Wie hei\xDFt der Regisseur von \u201EInception\u201C, \u201EInterstellar\u201C und \u201EOppenheimer\u201C?", answer: "Christopher Nolan", acceptedAnswers: ["Christopher Nolan", "Nolan"] },
      { points: 300, prompt: "Wie hei\xDFt der Deckname von Walter White in \u201EBreaking Bad\u201C?", answer: "Heisenberg", acceptedAnswers: ["Heisenberg"] },
      { points: 300, prompt: "Wer komponierte die Filmmusik zu \u201EDer K\xF6nig der L\xF6wen\u201C und \u201EInception\u201C?", answer: "Hans Zimmer", acceptedAnswers: ["Hans Zimmer", "Zimmer"] },
      { points: 300, prompt: "In welcher Serie k\xE4mpfen H\xE4user wie Stark und Lannister um den Eisernen Thron?", answer: "Game of Thrones", acceptedAnswers: ["Game of Thrones", "Das Lied von Eis und Feuer"] },
      { points: 300, prompt: "Welcher Regisseur schuf \u201EPulp Fiction\u201C und \u201EDjango Unchained\u201C?", answer: "Quentin Tarantino", acceptedAnswers: ["Quentin Tarantino", "Tarantino"] },
      { points: 300, prompt: "Wie hei\xDFt der fiktive Staat in \u201EBlack Panther\u201C?", answer: "Wakanda", acceptedAnswers: ["Wakanda"] },
      // 500 PTS
      { points: 500, prompt: "Welcher Film gewann 2020 als erster nicht-englischsprachiger Film den Oscar f\xFCr den besten Film?", answer: "Parasite", acceptedAnswers: ["Parasite", "Gisaengchung"] },
      { points: 500, prompt: "In welchem Jahr erschien der allererste \u201EStar Wars\u201C-Film im Kino?", answer: "1977", acceptedAnswers: ["1977"] },
      { points: 500, prompt: "Welcher Film von Studio Ghibli gewann 2003 den Oscar als bester Animationsfilm?", answer: "Chihiros Reise ins Zauberland", acceptedAnswers: ["Chihiros Reise ins Zauberland", "Spirited Away", "Chihiro"] },
      { points: 500, prompt: "Wie hei\xDFt der W\xFCstenplanet, auf dem \u201EDune\u201C haupts\xE4chlich spielt?", answer: "Arrakis", acceptedAnswers: ["Arrakis"] },
      { points: 500, prompt: "Wie hei\xDFt der japanische Regisseur des Klassikers \u201EDie sieben Samurai\u201C?", answer: "Akira Kurosawa", acceptedAnswers: ["Akira Kurosawa", "Kurosawa"] },
      { points: 500, prompt: "Wer f\xFChrte Regie bei dem Sci-Fi-Klassiker \u201E2001: Odyssee im Weltraum\u201C?", answer: "Stanley Kubrick", acceptedAnswers: ["Stanley Kubrick", "Kubrick"] }
    ]
  },
  {
    id: "cat_sport",
    name: "Sport",
    questions: [
      // 100 PTS
      { points: 100, prompt: "Wie viele Spieler einer Fu\xDFballmannschaft stehen regul\xE4r gleichzeitig auf dem Feld?", answer: "11", acceptedAnswers: ["11", "elf"] },
      { points: 100, prompt: "Wie viele Ringe zeigt das olympische Symbol?", answer: "5", acceptedAnswers: ["5", "f\xFCnf", "fuenf"] },
      { points: 100, prompt: "Wie lange dauert ein regul\xE4res Fu\xDFballspiel ohne Nachspielzeit (in Minuten)?", answer: "90", acceptedAnswers: ["90", "90 minuten", "neunzig"] },
      { points: 100, prompt: "Welche Farbe hat die Karte f\xFCr einen direkten Platzverweis im Fu\xDFball?", answer: "Rot", acceptedAnswers: ["Rot", "Rote Karte"] },
      { points: 100, prompt: "Wie hei\xDFt das ber\xFChmteste und \xE4lteste Radrennen Frankreichs?", answer: "Tour de France", acceptedAnswers: ["Tour de France", "TourdeFrance"] },
      { points: 100, prompt: "Wie hei\xDFt der Sprinter, der den 100-Meter-Weltrekord von 9,58 Sekunden h\xE4lt?", answer: "Usain Bolt", acceptedAnswers: ["Usain Bolt", "Bolt"] },
      // 200 PTS
      { points: 200, prompt: "In welcher Sportart gibt es vier \u201EGrand Slam\u201C-Turniere pro Jahr?", answer: "Tennis", acceptedAnswers: ["Tennis", "Golf"] },
      { points: 200, prompt: "In welcher Sportart wird der \u201ESuper Bowl\u201C ausgetragen?", answer: "American Football", acceptedAnswers: ["American Football", "Football"] },
      { points: 200, prompt: "Wie viele Spieler stehen beim Volleyball pro Team gleichzeitig auf dem Feld?", answer: "6", acceptedAnswers: ["6", "sechs"] },
      { points: 200, prompt: "Wie hei\xDFt das ber\xFChmte Rasen-Tennisturnier in London?", answer: "Wimbledon", acceptedAnswers: ["Wimbledon"] },
      { points: 200, prompt: "Wie viele Minuten dauert ein regul\xE4res Eishockey-Drittel?", answer: "20", acceptedAnswers: ["20", "zwanzig", "20 minuten"] },
      { points: 200, prompt: "Wie viele Punkte bringt ein Treffer von hinter der Drei-Punkte-Linie im Basketball?", answer: "3", acceptedAnswers: ["3", "drei"] },
      // 300 PTS
      { points: 300, prompt: "Welches Land gewann die erste Fu\xDFball-Weltmeisterschaft im Jahr 1930?", answer: "Uruguay", acceptedAnswers: ["Uruguay"] },
      { points: 300, prompt: "In welcher Stadt fanden die Olympischen Sommerspiele 2024 statt?", answer: "Paris", acceptedAnswers: ["Paris"] },
      { points: 300, prompt: "Wer f\xFChrte Argentinien 2022 in Katar als Kapit\xE4n zum WM-Titel?", answer: "Lionel Messi", acceptedAnswers: ["Lionel Messi", "Messi"] },
      { points: 300, prompt: "Welches Land gewann die meisten Fu\xDFball-Weltmeisterschaften der Herren insgesamt?", answer: "Brasilien", acceptedAnswers: ["Brasilien", "Brazil"] },
      { points: 300, prompt: "Wie nennt man es beim Golf, wenn man ein Loch mit genau einem Schlag einlocht?", answer: "Hole-in-One", acceptedAnswers: ["Hole-in-One", "Hole in One", "Ass"] },
      { points: 300, prompt: "Wie hei\xDFt die h\xF6chste Basketball-Profiliga in Nordamerika?", answer: "NBA", acceptedAnswers: ["NBA", "National Basketball Association"] },
      // 500 PTS
      { points: 500, prompt: "Wie viele Meter betr\xE4gt die exakte offizielle Distanz eines Marathonlaufs?", answer: "42195", acceptedAnswers: ["42195", "42.195", "42,195", "42195 meter", "42,195 km", "42.195 km", "42195m"] },
      { points: 500, prompt: "Wie viele Punkte betr\xE4gt ein regul\xE4res Maximum Break in einem einzelnen Snooker-Frame?", answer: "147", acceptedAnswers: ["147"] },
      { points: 500, prompt: "In welchem Jahr fand die erste offizielle FIFA Frauen-Fu\xDFball-Weltmeisterschaft statt?", answer: "1991", acceptedAnswers: ["1991"] },
      { points: 500, prompt: "Wie hei\xDFt die von einem US-Hochspringer 1968 revolutionierte R\xFCckw\xE4rts-Sprungtechnik?", answer: "Fosbury-Flop", acceptedAnswers: ["Fosbury-Flop", "Fosbury Flop"] },
      { points: 500, prompt: "In welchem franz\xF6sischen Skiort fanden 1924 die allerersten Olympischen Winterspiele statt?", answer: "Chamonix", acceptedAnswers: ["Chamonix"] },
      { points: 500, prompt: "Welcher Leichtathlet gewann 1936 in Berlin vier olympische Goldmedaillen?", answer: "Jesse Owens", acceptedAnswers: ["Jesse Owens", "Owens"] }
    ]
  },
  {
    id: "cat_wissenschaft",
    name: "Wissenschaft",
    questions: [
      // 100 PTS
      { points: 100, prompt: "Welches chemische Element hat das Symbol \u201EO\u201C?", answer: "Sauerstoff", acceptedAnswers: ["Sauerstoff", "Oxygen"] },
      { points: 100, prompt: "Bei wie viel Grad Celsius gefriert Wasser unter Normaldruck?", answer: "0", acceptedAnswers: ["0", "0 grad", "null", "0\xB0C", "0 c"] },
      { points: 100, prompt: "Wie lautet die chemische Formel f\xFCr Wasser?", answer: "H2O", acceptedAnswers: ["H2O", "H\u2082O"] },
      { points: 100, prompt: "Bei wie viel Grad Celsius siedet Wasser auf Meeresh\xF6he?", answer: "100", acceptedAnswers: ["100", "100 grad", "100\xB0C"] },
      { points: 100, prompt: "Welches chemische Element hat die Ordnungszahl 1 im Periodensystem?", answer: "Wasserstoff", acceptedAnswers: ["Wasserstoff", "Hydrogen", "H"] },
      { points: 100, prompt: "Wie hei\xDFt die Einheit f\xFCr die elektrische Spannung?", answer: "Volt", acceptedAnswers: ["Volt"] },
      // 200 PTS
      { points: 200, prompt: "Welches chemische Symbol steht f\xFCr Gold?", answer: "Au", acceptedAnswers: ["Au"] },
      { points: 200, prompt: "Welches Metall ist bei Raumtemperatur fl\xFCssig?", answer: "Quecksilber", acceptedAnswers: ["Quecksilber", "Hg"] },
      { points: 200, prompt: "Wer formulierte die allgemeine Relativit\xE4tstheorie?", answer: "Albert Einstein", acceptedAnswers: ["Albert Einstein", "Einstein"] },
      { points: 200, prompt: "Welches Gas macht mit rund 78 % den gr\xF6\xDFten Teil unserer Atemluft aus?", answer: "Stickstoff", acceptedAnswers: ["Stickstoff", "Nitrogen"] },
      { points: 200, prompt: "Wie hei\xDFt das h\xE4rteste nat\xFCrlich vorkommende Mineral auf der Mohs-Skala?", answer: "Diamant", acceptedAnswers: ["Diamant"] },
      { points: 200, prompt: "Welches chemische Element hat das Symbol \u201EFe\u201C?", answer: "Eisen", acceptedAnswers: ["Eisen", "Iron"] },
      // 300 PTS
      { points: 300, prompt: "Welches Organ im menschlichen K\xF6rper produziert das Hormon Insulin?", answer: "Bauchspeicheldr\xFCse", acceptedAnswers: ["Bauchspeicheldr\xFCse", "Bauchspeicheldruese", "Pankreas"] },
      { points: 300, prompt: "Wie hei\xDFt die Ma\xDFeinheit f\xFCr elektrischen Widerstand?", answer: "Ohm", acceptedAnswers: ["Ohm"] },
      { points: 300, prompt: "Wie nennt man das \u201EKraftwerk\u201C innerhalb einer biologischen Zelle?", answer: "Mitochondrium", acceptedAnswers: ["Mitochondrium", "Mitochondrien"] },
      { points: 300, prompt: "Welcher pH-Wert gilt f\xFCr reines Wasser bei Raumtemperatur als neutral?", answer: "7", acceptedAnswers: ["7", "sieben"] },
      { points: 300, prompt: "Wie nennt man den direkten \xDCbergang eines Stoffes vom festen in den gasf\xF6rmigen Zustand?", answer: "Sublimation", acceptedAnswers: ["Sublimation", "Sublimieren"] },
      { points: 300, prompt: "Welches Edelgas bringt in Leuchtr\xF6hren klassischerweise ein rotes Licht hervor?", answer: "Neon", acceptedAnswers: ["Neon"] },
      // 500 PTS
      { points: 500, prompt: "Welcher russische Chemiker ver\xF6ffentlichte 1869 das erste weithin anerkannte Periodensystem der Elemente?", answer: "Dmitri Mendelejew", acceptedAnswers: ["Dmitri Mendelejew", "Mendelejew", "Mendeleev"] },
      { points: 500, prompt: "Wie hei\xDFt die SI-Einheit der elektrischen Ladung?", answer: "Coulomb", acceptedAnswers: ["Coulomb"] },
      { points: 500, prompt: "Welches chemische Element besitzt im Periodensystem das Symbol \u201EW\u201C?", answer: "Wolfram", acceptedAnswers: ["Wolfram", "Tungsten"] },
      { points: 500, prompt: "Wie hei\xDFt die SI-Einheit des physikalischen Drucks?", answer: "Pascal", acceptedAnswers: ["Pascal"] },
      { points: 500, prompt: "Welches chemische Element tr\xE4gt das Symbol \u201EK\u201C?", answer: "Kalium", acceptedAnswers: ["Kalium", "Potassium"] },
      { points: 500, prompt: "Wie hei\xDFt der Vorgang, bei dem L\xF6sungsmittel durch eine halbdurchl\xE4ssige Membran diffundiert?", answer: "Osmose", acceptedAnswers: ["Osmose"] }
    ]
  },
  {
    id: "cat_allgemeinwissen",
    name: "Allgemeinwissen",
    questions: [
      // 100 PTS
      { points: 100, prompt: "Wie viele Minuten hat eine halbe Stunde?", answer: "30", acceptedAnswers: ["30", "drei\xDFig", "dreissig", "30 minuten"] },
      { points: 100, prompt: "Wie viele Tage hat ein Schaltjahr?", answer: "366", acceptedAnswers: ["366"] },
      { points: 100, prompt: "Wie viele Bundesl\xE4nder hat Deutschland?", answer: "16", acceptedAnswers: ["16", "sechzehn"] },
      { points: 100, prompt: "Wie viele Monate im Jahr haben genau 31 Tage?", answer: "7", acceptedAnswers: ["7", "sieben"] },
      { points: 100, prompt: "Welche Farbe entsteht, wenn man Blau und Gelb mischt?", answer: "Gr\xFCn", acceptedAnswers: ["Gr\xFCn", "Gruen"] },
      { points: 100, prompt: "Wie viele Felder hat ein klassisches Schachbrett?", answer: "64", acceptedAnswers: ["64", "vierundsechzig"] },
      // 200 PTS
      { points: 200, prompt: "Wie hei\xDFt die W\xE4hrung, die in Gro\xDFbritannien verwendet wird?", answer: "Pfund", acceptedAnswers: ["Pfund", "Britisches Pfund", "Pfund Sterling", "Pound"] },
      { points: 200, prompt: "Wie viele Sekunden hat eine ganze Stunde?", answer: "3600", acceptedAnswers: ["3600", "3.600", "3600 sekunden"] },
      { points: 200, prompt: "Wie viele Grad hat die Winkelsumme eines Dreiecks?", answer: "180", acceptedAnswers: ["180", "180 grad"] },
      { points: 200, prompt: "In welchem Jahr fiel die Berliner Mauer?", answer: "1989", acceptedAnswers: ["1989"] },
      { points: 200, prompt: "Wie hei\xDFt die kleinste anerkannte Hunderasse der Welt?", answer: "Chihuahua", acceptedAnswers: ["Chihuahua"] },
      { points: 200, prompt: "In welchem Land steht der schiefe Turm von Pisa?", answer: "Italien", acceptedAnswers: ["Italien"] },
      // 300 PTS
      { points: 300, prompt: "Aus welchem Land stammt urspr\xFCnglich die Erfindung des Kompasses?", answer: "China", acceptedAnswers: ["China"] },
      { points: 300, prompt: "Wie hei\xDFt das gr\xF6\xDFte Binnengew\xE4sser der Erde (eigentlich ein Salzsee)?", answer: "Kaspisches Meer", acceptedAnswers: ["Kaspisches Meer", "Kaspisee"] },
      { points: 300, prompt: "Wie hei\xDFt die W\xE4hrung, die in der Schweiz genutzt wird?", answer: "Schweizer Franken", acceptedAnswers: ["Schweizer Franken", "Franken", "CHF"] },
      { points: 300, prompt: "Wie viele Z\xE4hne besitzt ein ausgewachsener Mensch normalerweise einschlie\xDFlich Weisheitsz\xE4hnen?", answer: "32", acceptedAnswers: ["32", "zweiunddrei\xDFig", "zweiunddreissig"] },
      { points: 300, prompt: "In welcher Stadt findet jedes Jahr das ber\xFChmte M\xFCnchner Oktoberfest statt?", answer: "M\xFCnchen", acceptedAnswers: ["M\xFCnchen", "Muenchen"] },
      { points: 300, prompt: "Wie hei\xDFt die r\xF6mische Zahl f\xFCr 500?", answer: "D", acceptedAnswers: ["D"] },
      // 500 PTS
      { points: 500, prompt: "Wie nennt man eine Zahl, die nur durch 1 und sich selbst teilbar ist und gr\xF6\xDFer als 1 ist?", answer: "Primzahl", acceptedAnswers: ["Primzahl"] },
      { points: 500, prompt: "Welcher Kalender ersetzte 1582 in vielen L\xE4ndern den julianischen Kalender?", answer: "Gregorianischer Kalender", acceptedAnswers: ["Gregorianischer Kalender", "Gregorianisch"] },
      { points: 500, prompt: "Wie viele Zeitzonen umfasst das Staatsgebiet von Frankreich inklusive seiner \xDCberseegebiete?", answer: "12", acceptedAnswers: ["12", "zw\xF6lf", "zwoelf"] },
      { points: 500, prompt: "In welchem Jahr wurde der Euro als Bargeld in zw\xF6lf europ\xE4ischen L\xE4ndern eingef\xFChrt?", answer: "2002", acceptedAnswers: ["2002"] },
      { points: 500, prompt: "Wie nennt man ein Vieleck mit genau zw\xF6lf Seiten?", answer: "Zw\xF6lfeck", acceptedAnswers: ["Zw\xF6lfeck", "Dodekagon", "Zwoelfeck"] },
      { points: 500, prompt: "Welches Land schenkte den USA 1886 die Freiheitsstatue?", answer: "Frankreich", acceptedAnswers: ["Frankreich", "France"] }
    ]
  },
  {
    id: "cat_musik",
    name: "Musik",
    questions: [
      // 100 PTS
      { points: 100, prompt: "Wie viele Saiten hat eine klassische Standard-Gitarre?", answer: "6", acceptedAnswers: ["6", "sechs"] },
      { points: 100, prompt: "Wie viele Saiten hat eine klassische Violine (Geige)?", answer: "4", acceptedAnswers: ["4", "vier"] },
      { points: 100, prompt: "Wen nennt man den \u201EKing of Pop\u201C?", answer: "Michael Jackson", acceptedAnswers: ["Michael Jackson", "Jackson"] },
      { points: 100, prompt: "In welcher \xF6sterreichischen Stadt wurde Wolfgang Amadeus Mozart geboren?", answer: "Salzburg", acceptedAnswers: ["Salzburg"] },
      { points: 100, prompt: "Aus welchem Land kommt die Popgruppe ABBA?", answer: "Schweden", acceptedAnswers: ["Schweden"] },
      { points: 100, prompt: "Welche britische Band sang den Welthit \u201EBohemian Rhapsody\u201C?", answer: "Queen", acceptedAnswers: ["Queen"] },
      // 200 PTS
      { points: 200, prompt: "Wie hei\xDFt der S\xE4nger der Band \u201EColdplay\u201C?", answer: "Chris Martin", acceptedAnswers: ["Chris Martin", "Martin"] },
      { points: 200, prompt: "Aus welcher Stadt stammen \u201EThe Beatles\u201C?", answer: "Liverpool", acceptedAnswers: ["Liverpool"] },
      { points: 200, prompt: "Welche Band landete mit \u201ESmells Like Teen Spirit\u201C einen Grunge-Welthit?", answer: "Nirvana", acceptedAnswers: ["Nirvana"] },
      { points: 200, prompt: "Welcher deutsche Komponist schrieb die \u201E9. Sinfonie\u201C mit der \u201EOde an die Freude\u201C?", answer: "Ludwig van Beethoven", acceptedAnswers: ["Ludwig van Beethoven", "Beethoven"] },
      { points: 200, prompt: "Wie nennt man das Taktger\xE4t, das Musikern das Tempo vorgibt?", answer: "Metronom", acceptedAnswers: ["Metronom"] },
      { points: 200, prompt: "Wie hei\xDFt das tiefste Streichinstrument im klassischen Orchester?", answer: "Kontrabass", acceptedAnswers: ["Kontrabass", "Bass"] },
      // 300 PTS
      { points: 300, prompt: "Wie viele wei\xDFe Tasten besitzt ein modernes Standard-Klavier mit 88 Tasten?", answer: "52", acceptedAnswers: ["52", "zweiundf\xFCnfzig", "zweiundfuenfzig"] },
      { points: 300, prompt: "Wie viele Halbt\xF6ne umfasst eine komplette Oktave?", answer: "12", acceptedAnswers: ["12", "zw\xF6lf", "zwoelf"] },
      { points: 300, prompt: "Aus welchem Land stammt der Komponist Edvard Grieg?", answer: "Norwegen", acceptedAnswers: ["Norwegen"] },
      { points: 300, prompt: "Welcher franz\xF6sische Komponist schuf die Oper \u201ECarmen\u201C?", answer: "Georges Bizet", acceptedAnswers: ["Georges Bizet", "Bizet"] },
      { points: 300, prompt: "Wie hei\xDFt die bekannteste sinfonische Dichtung von Bed\u0159ich Smetana \xFCber einen Fluss in Tschechien?", answer: "Die Moldau", acceptedAnswers: ["Die Moldau", "Moldau", "Vltava"] },
      { points: 300, prompt: "Welche Tonart gilt bei wei\xDFen Klaviertasten ab C ohne Vorzeichen als Grund-Durtonart?", answer: "C-Dur", acceptedAnswers: ["C-Dur", "C Dur", "C"] },
      // 500 PTS
      { points: 500, prompt: "Welcher franz\xF6sische Komponist schuf 1928 das Orchesterwerk \u201EBol\xE9ro\u201C?", answer: "Maurice Ravel", acceptedAnswers: ["Maurice Ravel", "Ravel"] },
      { points: 500, prompt: "Wer schrieb das Libretto zu Mozarts Oper \u201EDie Zauberfl\xF6te\u201C?", answer: "Emanuel Schikaneder", acceptedAnswers: ["Emanuel Schikaneder", "Schikaneder"] },
      { points: 500, prompt: "Wie viele Saiten hat eine klassische Doppelpedal-Konzert-Harfe normalerweise?", answer: "47", acceptedAnswers: ["47", "siebenundvierzig"] },
      { points: 500, prompt: "Von welchem romantischen Komponisten stammt der Klavierzyklus \u201EKinderszenen\u201C mit der \u201ETr\xE4umerei\u201C?", answer: "Robert Schumann", acceptedAnswers: ["Robert Schumann", "Schumann"] },
      { points: 500, prompt: "Wie nennt man ein musikalisches Intervall von genau sieben Halbt\xF6nen (z. B. C bis G)?", answer: "Quinte", acceptedAnswers: ["Quinte", "Reine Quinte"] },
      { points: 500, prompt: "Welcher Komponist schuf die ber\xFChmten \u201EGoldberg-Variationen\u201C?", answer: "Johann Sebastian Bach", acceptedAnswers: ["Johann Sebastian Bach", "Bach"] }
    ]
  },
  {
    id: "cat_technik",
    name: "Technik & Gaming",
    questions: [
      // 100 PTS
      { points: 100, prompt: "Wie hei\xDFt der rote Klempner mit M\xFCtze aus den Nintendo-Spielen?", answer: "Mario", acceptedAnswers: ["Mario", "Super Mario"] },
      { points: 100, prompt: "Welches Unternehmen entwickelte die PlayStation?", answer: "Sony", acceptedAnswers: ["Sony"] },
      { points: 100, prompt: "Welches Unternehmen stellt die Xbox-Spielkonsole her?", answer: "Microsoft", acceptedAnswers: ["Microsoft"] },
      { points: 100, prompt: "Wie hei\xDFt das gelbe Elektro-Pok\xE9mon aus der ersten Generation?", answer: "Pikachu", acceptedAnswers: ["Pikachu"] },
      { points: 100, prompt: "Wie hei\xDFt der Held mit gr\xFCnem Gewand in \u201EThe Legend of Zelda\u201C?", answer: "Link", acceptedAnswers: ["Link"] },
      { points: 100, prompt: "Wie hei\xDFt das Betriebssystem mit dem Pinguin \u201ETux\u201C als Maskottchen?", answer: "Linux", acceptedAnswers: ["Linux"] },
      // 200 PTS
      { points: 200, prompt: "Wof\xFCr steht die Abk\xFCrzung \u201ECPU\u201C in einem Computer?", answer: "Central Processing Unit", acceptedAnswers: ["Central Processing Unit", "Zentraleinheit", "Prozessor"] },
      { points: 200, prompt: "Wie hei\xDFt die gr\xFCne Kreatur aus Minecraft, die beim N\xE4hern explodiert?", answer: "Creeper", acceptedAnswers: ["Creeper"] },
      { points: 200, prompt: "Wof\xFCr steht \u201ERAM\u201C im Computer?", answer: "Random Access Memory", acceptedAnswers: ["Random Access Memory", "Arbeitsspeicher"] },
      { points: 200, prompt: "Wie viele Bits bilden zusammen genau ein klassisches Byte?", answer: "8", acceptedAnswers: ["8", "acht"] },
      { points: 200, prompt: "In welchem Jahr erschien das erste iPhone von Apple?", answer: "2007", acceptedAnswers: ["2007"] },
      { points: 200, prompt: "In welchem Jahr erschien die erste Nintendo Switch?", answer: "2017", acceptedAnswers: ["2017"] },
      // 300 PTS
      { points: 300, prompt: "Wof\xFCr steht die Abk\xFCrzung \u201EHTML\u201C im Web?", answer: "Hypertext Markup Language", acceptedAnswers: ["Hypertext Markup Language"] },
      { points: 300, prompt: "Wie lautet der b\xFCrgerliche Name von Minecraft-Erfinder \u201ENotch\u201C?", answer: "Markus Persson", acceptedAnswers: ["Markus Persson", "Persson"] },
      { points: 300, prompt: "Wof\xFCr steht \u201EURL\u201C bei einer Internetadresse?", answer: "Uniform Resource Locator", acceptedAnswers: ["Uniform Resource Locator"] },
      { points: 300, prompt: "Welche Zahl steht im Bin\xE4rsystem f\xFCr die Dezimalzahl 5?", answer: "101", acceptedAnswers: ["101"] },
      { points: 300, prompt: "Wie hei\xDFt der Standard-Port f\xFCr unverschl\xFCsseltes HTTP im Internet?", answer: "80", acceptedAnswers: ["80"] },
      { points: 300, prompt: "Wof\xFCr steht die Dateierweiterung \u201EPNG\u201C bei Bildern?", answer: "Portable Network Graphics", acceptedAnswers: ["Portable Network Graphics"] },
      // 500 PTS
      { points: 500, prompt: "Welcher deutsche Ingenieur baute 1941 mit der Z3 den ersten funktionsf\xE4higen Digitalrechner der Welt?", answer: "Konrad Zuse", acceptedAnswers: ["Konrad Zuse", "Zuse"] },
      { points: 500, prompt: "Welcher finnische Programmierer initiierte 1991 den Linux-Kernel?", answer: "Linus Torvalds", acceptedAnswers: ["Linus Torvalds", "Torvalds"] },
      { points: 500, prompt: "\xDCber welchen Standard-TCP-Port l\xE4uft verschl\xFCsseltes HTTPS?", answer: "443", acceptedAnswers: ["443"] },
      { points: 500, prompt: "Welchen dezimalen ASCII-Code besitzt der Gro\xDFbuchstabe \u201EA\u201C?", answer: "65", acceptedAnswers: ["65"] },
      { points: 500, prompt: "Wer entwickelte ma\xDFgeblich die Programmiersprache C und das Betriebssystem Unix mit?", answer: "Dennis Ritchie", acceptedAnswers: ["Dennis Ritchie", "Ritchie"] },
      { points: 500, prompt: "Wie hei\xDFt das 1969 gestartete Forschungsnetz, das als Vorl\xE4ufer des heutigen Internets gilt?", answer: "ARPANET", acceptedAnswers: ["ARPANET", "Arpanet"] }
    ]
  },
  {
    id: "cat_geschichte",
    name: "Geschichte",
    questions: [
      // 100 PTS
      { points: 100, prompt: "In welchem Land stehen die ber\xFChmten Pyramiden von Gizeh?", answer: "\xC4gypten", acceptedAnswers: ["\xC4gypten", "Aegypten"] },
      { points: 100, prompt: "Wie hie\xDF das Schiff, das 1912 auf seiner Jungfernfahrt sank?", answer: "Titanic", acceptedAnswers: ["Titanic", "RMS Titanic"] },
      { points: 100, prompt: "In welchem Jahr landeten die ersten Menschen auf dem Mond?", answer: "1969", acceptedAnswers: ["1969"] },
      { points: 100, prompt: "In welchem Jahr endete der Zweite Weltkrieg in Europa?", answer: "1945", acceptedAnswers: ["1945"] },
      { points: 100, prompt: "In welchem Jahr wurde Deutschland wiedervereinigt?", answer: "1990", acceptedAnswers: ["1990"] },
      { points: 100, prompt: "Welcher r\xF6mische Feldherr wurde an den Iden des M\xE4rz ermordet?", answer: "Julius Caesar", acceptedAnswers: ["Julius Caesar", "Caesar", "C\xE4sar", "Julius C\xE4sar"] },
      // 200 PTS
      { points: 200, prompt: "Wer entdeckte im Jahr 1492 Amerika im Auftrag Spaniens?", answer: "Christoph Kolumbus", acceptedAnswers: ["Christoph Kolumbus", "Kolumbus", "Columbus", "Christopher Columbus"] },
      { points: 200, prompt: "Welcher Erfinder entwickelte in Mainz den modernen Buchdruck mit beweglichen Lettern?", answer: "Johannes Gutenberg", acceptedAnswers: ["Johannes Gutenberg", "Gutenberg"] },
      { points: 200, prompt: "Wie hie\xDF die letzte Pharaonin \xC4gyptens?", answer: "Kleopatra", acceptedAnswers: ["Kleopatra", "Cleopatra", "Kleopatra VII"] },
      { points: 200, prompt: "Wie hie\xDF der erste Bundeskanzler der Bundesrepublik Deutschland?", answer: "Konrad Adenauer", acceptedAnswers: ["Konrad Adenauer", "Adenauer"] },
      { points: 200, prompt: "In welchem Jahr begann der Erste Weltkrieg?", answer: "1914", acceptedAnswers: ["1914"] },
      { points: 200, prompt: "Welcher Vulkan versch\xFCttete im Jahr 79 n. Chr. die r\xF6mische Stadt Pompeji?", answer: "Vesuv", acceptedAnswers: ["Vesuv", "Der Vesuv"] },
      // 300 PTS
      { points: 300, prompt: "In welchem Jahr begann die Franz\xF6sische Revolution?", answer: "1789", acceptedAnswers: ["1789"] },
      { points: 300, prompt: "Wie hie\xDF die antike Handelsstadt in Nordafrika, die gegen Rom die Punischen Kriege f\xFChrte?", answer: "Karthago", acceptedAnswers: ["Karthago", "Carthago"] },
      { points: 300, prompt: "Welches antike Weltwunder war ein riesiger Leuchtturm in \xC4gypten?", answer: "Leuchtturm von Alexandria", acceptedAnswers: ["Leuchtturm von Alexandria", "Pharos", "Alexandria"] },
      { points: 300, prompt: "Welche r\xF6mische Mauer trennte Nordengland vom Gebiet der Pikten?", answer: "Hadrianswall", acceptedAnswers: ["Hadrianswall", "Hadrians Wall", "Wall des Hadrian"] },
      { points: 300, prompt: "In welchem Jahr ver\xF6ffentlichte Martin Luther der \xDCberlieferung nach seine 95 Thesen?", answer: "1517", acceptedAnswers: ["1517"] },
      { points: 300, prompt: "In welchem Jahr wurde der Vertrag von Versailles unterzeichnet?", answer: "1919", acceptedAnswers: ["1919"] },
      // 500 PTS
      { points: 500, prompt: "In welchem Jahr beendete der Westf\xE4lische Frieden den Drei\xDFigj\xE4hrigen Krieg?", answer: "1648", acceptedAnswers: ["1648"] },
      { points: 500, prompt: "In welchem Jahr unterzeichnete der englische K\xF6nig Johann Ohneland die Magna Carta?", answer: "1215", acceptedAnswers: ["1215"] },
      { points: 500, prompt: "In welchem Jahr eroberten die Osmanen die Stadt Konstantinopel?", answer: "1453", acceptedAnswers: ["1453"] },
      { points: 500, prompt: "In welchem Jahr nach Christus fand die ber\xFChmte Varusschlacht im Teutoburger Wald statt?", answer: "9", acceptedAnswers: ["9", "9 n. chr.", "9 n. chr", "9 n chr"] },
      { points: 500, prompt: "In welchem Jahr wurde Karl der Gro\xDFe in Rom zum Kaiser gekr\xF6nt?", answer: "800", acceptedAnswers: ["800"] },
      { points: 500, prompt: "In welchem Jahr fand die entscheidende Schlacht bei Waterloo statt?", answer: "1815", acceptedAnswers: ["1815"] }
    ]
  },
  {
    id: "cat_essen",
    name: "Essen & Trinken",
    questions: [
      // 100 PTS
      { points: 100, prompt: "Aus welchem Land stammt urspr\xFCnglich die Pizza?", answer: "Italien", acceptedAnswers: ["Italien"] },
      { points: 100, prompt: "Was ist die Hauptzutat von Guacamole?", answer: "Avocado", acceptedAnswers: ["Avocado", "Avocados"] },
      { points: 100, prompt: "Welches Gem\xFCse gibt Pommes frites ihre Basis?", answer: "Kartoffel", acceptedAnswers: ["Kartoffel", "Kartoffeln"] },
      { points: 100, prompt: "Aus welchem Getreide wird klassisches japanisches Sushi haupts\xE4chlich gerollt?", answer: "Reis", acceptedAnswers: ["Reis", "Sushireis"] },
      { points: 100, prompt: "Welche Frucht liefert die Grundlage f\xFCr Rosinen?", answer: "Weintraube", acceptedAnswers: ["Weintraube", "Traube", "Trauben", "Weintrauben"] },
      { points: 100, prompt: "Welches Getr\xE4nk wird aus gemahlenen ger\xF6steten Bohnen aufgebr\xFCht?", answer: "Kaffee", acceptedAnswers: ["Kaffee", "Espresso"] },
      // 200 PTS
      { points: 200, prompt: "Aus welcher H\xFClsenfrucht wird klassischer Hummus hergestellt?", answer: "Kichererbse", acceptedAnswers: ["Kichererbse", "Kichererbsen"] },
      { points: 200, prompt: "Welcher K\xE4se geh\xF6rt traditionell auf eine echte Pizza Margherita?", answer: "Mozzarella", acceptedAnswers: ["Mozzarella"] },
      { points: 200, prompt: "Aus welcher Bohne wird Schokolade hergestellt?", answer: "Kakaobohne", acceptedAnswers: ["Kakaobohne", "Kakao", "Kakaobohnen"] },
      { points: 200, prompt: "Welche Nuss ist die Hauptzutat von echtem Marzipan?", answer: "Mandel", acceptedAnswers: ["Mandel", "Mandeln"] },
      { points: 200, prompt: "Wie nennt man den japanischen Meerrettich, der oft zu Sushi gereicht wird?", answer: "Wasabi", acceptedAnswers: ["Wasabi"] },
      { points: 200, prompt: "Aus welchem Land stammt die spanische Reispfanne \u201EPaella\u201C?", answer: "Spanien", acceptedAnswers: ["Spanien"] },
      // 300 PTS
      { points: 300, prompt: "Welches Gew\xFCrz gilt als das teuerste der Welt?", answer: "Safran", acceptedAnswers: ["Safran"] },
      { points: 300, prompt: "Wie hei\xDFt das japanische Gericht aus d\xFCnn geschnittenem rohem Fisch ohne Reis?", answer: "Sashimi", acceptedAnswers: ["Sashimi"] },
      { points: 300, prompt: "Wie nennt man den japanischen Geschmackssinn f\xFCr herzhaft-w\xFCrzig (f\xFCnfte Geschmacksrichtung)?", answer: "Umami", acceptedAnswers: ["Umami"] },
      { points: 300, prompt: "Wie hei\xDFt der traditionelle wei\xDFe Salzlakenk\xE4se aus Schafs- und Ziegenmilch im griechischen Bauernsalat?", answer: "Feta", acceptedAnswers: ["Feta", "Schafsk\xE4se"] },
      { points: 300, prompt: "Welches ber\xFChmte italienische Gericht wird klassisch mit Guanciale, Ei, Pecorino und Pfeffer zubereitet?", answer: "Carbonara", acceptedAnswers: ["Carbonara", "Spaghetti Carbonara"] },
      { points: 300, prompt: "Aus welcher Pflanze werden echte Kapern geerntet?", answer: "Kapernstrauch", acceptedAnswers: ["Kapernstrauch", "Kaper", "Knospen"] },
      // 500 PTS
      { points: 500, prompt: "In welcher italienischen Stadt liegt der Ursprung des Tiramisu laut g\xE4ngigster \xDCberlieferung?", answer: "Treviso", acceptedAnswers: ["Treviso"] },
      { points: 500, prompt: "Aus welcher franz\xF6sischen Hafenstadt stammt die ber\xFChmte Fischsuppe Bouillabaisse?", answer: "Marseille", acceptedAnswers: ["Marseille"] },
      { points: 500, prompt: "Aus den Bl\xFCtenf\xE4den welcher Pflanze wird echter Safran gewonnen?", answer: "Krokus", acceptedAnswers: ["Krokus", "Safrankrokus"] },
      { points: 500, prompt: "Welcher kleine Fisch ist ein traditioneller Bestandteil der klassischen englischen Worcestersauce?", answer: "Sardelle", acceptedAnswers: ["Sardelle", "Sardellen", "Anchovis"] },
      { points: 500, prompt: "Wie hei\xDFt die mexikanische Schokoladen-Chili-Sauce zu herzhaften Gerichten?", answer: "Mole", acceptedAnswers: ["Mole", "Mole poblano"] },
      { points: 500, prompt: "Wie nennt man den klassischen italienischen Blauschimmelk\xE4se aus der Lombardei?", answer: "Gorgonzola", acceptedAnswers: ["Gorgonzola"] }
    ]
  },
  {
    id: "cat_natur",
    name: "Natur & Tiere",
    questions: [
      // 100 PTS
      { points: 100, prompt: "Welches ist das gr\xF6\xDFte lebende Lands\xE4ugetier der Erde?", answer: "Elefant", acceptedAnswers: ["Elefant", "Afrikanischer Elefant"] },
      { points: 100, prompt: "Wie viele Beine hat eine echte Spinne?", answer: "8", acceptedAnswers: ["8", "acht"] },
      { points: 100, prompt: "Welches ist das schnellste Landtier der Welt?", answer: "Gepard", acceptedAnswers: ["Gepard"] },
      { points: 100, prompt: "Welches Tier gilt wegen seines langen Halses als das h\xF6chste Landtier der Welt?", answer: "Giraffe", acceptedAnswers: ["Giraffe"] },
      { points: 100, prompt: "Welches Insekt produziert Honig?", answer: "Biene", acceptedAnswers: ["Biene", "Honigbiene", "Bienen"] },
      { points: 100, prompt: "Wie viele Beine hat eine Ameise oder ein anderes Insekt?", answer: "6", acceptedAnswers: ["6", "sechs"] },
      // 200 PTS
      { points: 200, prompt: "Wie viele Herzen besitzt ein Oktopus?", answer: "3", acceptedAnswers: ["3", "drei"] },
      { points: 200, prompt: "Welches ist das gr\xF6\xDFte jemals lebende Tier der Erde?", answer: "Blauwal", acceptedAnswers: ["Blauwal"] },
      { points: 200, prompt: "Welches S\xE4ugetier kann tats\xE4chlich aus eigener Kraft aktiv fliegen?", answer: "Fledermaus", acceptedAnswers: ["Fledermaus", "Flederm\xE4use", "Flughund"] },
      { points: 200, prompt: "Wie nennt man den Vorgang, bei dem Pflanzen mithilfe von Licht Zucker produzieren?", answer: "Photosynthese", acceptedAnswers: ["Photosynthese", "Fotosynthese"] },
      { points: 200, prompt: "Welcher Vogel kann als einziger dauerhaft r\xFCckw\xE4rts fliegen?", answer: "Kolibri", acceptedAnswers: ["Kolibri", "Kolibris"] },
      { points: 200, prompt: "Wie nennt man ein weibliches Pferd?", answer: "Stute", acceptedAnswers: ["Stute"] },
      // 300 PTS
      { points: 300, prompt: "Wie nennt man die Verwandlung von einer Raupe zum Schmetterling?", answer: "Metamorphose", acceptedAnswers: ["Metamorphose", "Verpuppung"] },
      { points: 300, prompt: "Welches australische S\xE4ugetier legt neben dem Ameisenigel Eier?", answer: "Schnabeltier", acceptedAnswers: ["Schnabeltier"] },
      { points: 300, prompt: "Wie hei\xDFt die gr\xF6\xDFte lebende Echse der Welt, die in Indonesien lebt?", answer: "Komodowaran", acceptedAnswers: ["Komodowaran", "Komodo-Waran"] },
      { points: 300, prompt: "Wie nennt man Tiere, die sowohl an Land als auch im Wasser leben (z. B. Fr\xF6sche)?", answer: "Amphibien", acceptedAnswers: ["Amphibien", "Lurche"] },
      { points: 300, prompt: "Welches Meeres-S\xE4ugetier nutzt ein langes, gedrehtes Horn, das eigentlich ein Zahn ist?", answer: "Narwal", acceptedAnswers: ["Narwal"] },
      { points: 300, prompt: "Welcher Kontinent ist der einzige, auf dem Pinguine in riesigen Kolonien im ewigen Eis leben?", answer: "Antarktis", acceptedAnswers: ["Antarktis", "S\xFCdpol"] },
      // 500 PTS
      { points: 500, prompt: "Wie hei\xDFt der extrem widerstandsf\xE4hige mexikanische Schwanzlurch, der Gliedma\xDFen nachwachsen l\xE4sst?", answer: "Axolotl", acceptedAnswers: ["Axolotl"] },
      { points: 500, prompt: "Wie nennt man das mikroskopisch kleine Tier, das Vakuum, Frost und extreme Strahlung \xFCberlebt?", answer: "B\xE4rtierchen", acceptedAnswers: ["B\xE4rtierchen", "Baertierchen", "Tardigrade"] },
      { points: 500, prompt: "Wie hei\xDFt das gr\xFCne Blattpigment, das Pflanzen f\xFCr die Photosynthese ben\xF6tigen?", answer: "Chlorophyll", acceptedAnswers: ["Chlorophyll"] },
      { points: 500, prompt: "Wie nennt man die Symbiose zwischen einem Pilz und einer Alge bzw. einem Cyanobakterium?", answer: "Flechte", acceptedAnswers: ["Flechte", "Flechten"] },
      { points: 500, prompt: "Welcher Baum gilt als gr\xF6\xDFte bekannte lebende Pflanzenart nach Holzvolumen (in Kalifornien)?", answer: "Riesenmammutbaum", acceptedAnswers: ["Riesenmammutbaum", "Mammutbaum", "Sequoiadendron"] },
      { points: 500, prompt: "Wie nennt man wechselwarme Tiere im Fachbegriff?", answer: "poikilotherm", acceptedAnswers: ["poikilotherm", "ektotherm"] }
    ]
  },
  {
    id: "cat_sprache",
    name: "Sprache & Literatur",
    questions: [
      // 100 PTS
      { points: 100, prompt: "Wie hei\xDFt der Autor von \u201EFaust\u201C?", answer: "Johann Wolfgang von Goethe", acceptedAnswers: ["Johann Wolfgang von Goethe", "Goethe"] },
      { points: 100, prompt: "Wie viele Buchstaben hat das deutsche Standard-Alphabet ohne Umlaute und \xDF?", answer: "26", acceptedAnswers: ["26", "sechsundzwanzig"] },
      { points: 100, prompt: "Wie hei\xDFt der ber\xFChmte englische Dramatiker, der \u201ERomeo und Julia\u201C schrieb?", answer: "William Shakespeare", acceptedAnswers: ["William Shakespeare", "Shakespeare"] },
      { points: 100, prompt: "Wie viele Vokale (a, e, i, o, u) gibt es im deutschen Grundalphabet?", answer: "5", acceptedAnswers: ["5", "f\xFCnf", "fuenf"] },
      { points: 100, prompt: "Wer schrieb die Jugendb\xFCcher rund um \u201EHarry Potter\u201C?", answer: "J. K. Rowling", acceptedAnswers: ["J. K. Rowling", "Rowling", "Joanne K. Rowling", "Joanne Rowling"] },
      { points: 100, prompt: "Wer schrieb die Kinderb\xFCcher um \u201EPippi Langstrumpf\u201C?", answer: "Astrid Lindgren", acceptedAnswers: ["Astrid Lindgren", "Lindgren"] },
      // 200 PTS
      { points: 200, prompt: "Wie nennt man ein Wort, das vorw\xE4rts und r\xFCckw\xE4rts gelesen gleich lautet (z. B. Lagerregal)?", answer: "Palindrom", acceptedAnswers: ["Palindrom"] },
      { points: 200, prompt: "Wer schrieb die Romanreihe \u201EDer Herr der Ringe\u201C?", answer: "J. R. R. Tolkien", acceptedAnswers: ["J. R. R. Tolkien", "Tolkien", "JRR Tolkien", "John Ronald Reuel Tolkien"] },
      { points: 200, prompt: "Welcher deutsche Dichter verfasste das Drama \u201EWilhelm Tell\u201C?", answer: "Friedrich Schiller", acceptedAnswers: ["Friedrich Schiller", "Schiller"] },
      { points: 200, prompt: "Wie nennt man ein Wort mit gegenteiliger Bedeutung (z. B. hei\xDF / kalt)?", answer: "Antonym", acceptedAnswers: ["Antonym", "Gegenteil", "Gegenwort"] },
      { points: 200, prompt: "Welches Br\xFCderpaar sammelte im 19. Jahrhundert ber\xFChmte deutsche M\xE4rchen?", answer: "Br\xFCder Grimm", acceptedAnswers: ["Br\xFCder Grimm", "Brueder Grimm", "Gebr\xFCder Grimm", "Grimm"] },
      { points: 200, prompt: "Wie hei\xDFt der Roman von George Orwell \xFCber \xDCberwachung und \u201EBig Brother\u201C?", answer: "1984", acceptedAnswers: ["1984", "Neunzehnhundertvierundachtzig", "Nineteen Eighty-Four"] },
      // 300 PTS
      { points: 300, prompt: "Wer schrieb das weltber\xFChmte Buch \u201EDer kleine Prinz\u201C?", answer: "Antoine de Saint-Exup\xE9ry", acceptedAnswers: ["Antoine de Saint-Exup\xE9ry", "Saint-Exupery", "Saint-Exup\xE9ry"] },
      { points: 300, prompt: "Wie nennt man die Lehre von der Herkunft und Geschichte der W\xF6rter?", answer: "Etymologie", acceptedAnswers: ["Etymologie"] },
      { points: 300, prompt: "Wie hei\xDFt das ber\xFChmte Epos von Homer \xFCber die Irrfahrt des Odysseus?", answer: "Odyssee", acceptedAnswers: ["Odyssee", "Die Odyssee"] },
      { points: 300, prompt: "Wie hei\xDFt die Hauptfigur in Franz Kafkas Erz\xE4hlung \u201EDie Verwandlung\u201C?", answer: "Gregor Samsa", acceptedAnswers: ["Gregor Samsa", "Samsa"] },
      { points: 300, prompt: "Aus welcher Sprache stammt das international verwendete Lehnwort \u201EKindergarten\u201C?", answer: "Deutsch", acceptedAnswers: ["Deutsch"] },
      { points: 300, prompt: "Wie nennt man ein Wort, das genau die gleiche Aussprache oder Schreibweise wie ein anderes hat, aber etwas anderes bedeutet (z. B. Bank)?", answer: "Homonym", acceptedAnswers: ["Homonym"] },
      // 500 PTS
      { points: 500, prompt: "Wie nennt man das Stilmittel aus zwei sich widersprechenden Begriffen (z. B. \u201Ebitters\xFC\xDF\u201C oder \u201Ealter Knabe\u201C)?", answer: "Oxymoron", acceptedAnswers: ["Oxymoron"] },
      { points: 500, prompt: "Wie nennt man eine \xFCberkreuzte Anordnung von Satzgliedern im Stilmittel (z. B. \u201EDie Kunst ist lang, und kurz ist unser Leben\u201C)?", answer: "Chiasmus", acceptedAnswers: ["Chiasmus"] },
      { points: 500, prompt: "Welcher italienische Dichter verfasste das Versepos \u201EDie G\xF6ttliche Kom\xF6die\u201C?", answer: "Dante Alighieri", acceptedAnswers: ["Dante Alighieri", "Dante"] },
      { points: 500, prompt: "Wie hei\xDFt der erste Roman in Thomas Manns gro\xDFem Gesellschaftswerk \xFCber eine L\xFCbecker Kaufmannsfamilie?", answer: "Buddenbrooks", acceptedAnswers: ["Buddenbrooks", "Die Buddenbrooks"] },
      { points: 500, prompt: "Wie nennt man die japanische Kurzgedichtform aus genau drei Zeilen mit 5-7-5 Silben?", answer: "Haiku", acceptedAnswers: ["Haiku"] },
      { points: 500, prompt: "Wie hei\xDFt der Erz\xE4hler in Herman Melvilles Roman \u201EMoby-Dick\u201C (bekannt durch den ersten Satz \u201ENennt mich ...\u201C)?", answer: "Ismael", acceptedAnswers: ["Ismael", "Ishmael"] }
    ]
  },
  {
    id: "cat_weltraum",
    name: "Weltraum & Astronomie",
    questions: [
      // 100 PTS
      { points: 100, prompt: "Wie hei\xDFt der Stern im Zentrum unseres Sonnensystems?", answer: "Sonne", acceptedAnswers: ["Sonne", "Die Sonne"] },
      { points: 100, prompt: "Wie hei\xDFt der nat\xFCrliche Satellit, der die Erde umkreist?", answer: "Mond", acceptedAnswers: ["Mond", "Der Mond"] },
      { points: 100, prompt: "Welcher Planet ist der gr\xF6\xDFte in unserem Sonnensystem?", answer: "Jupiter", acceptedAnswers: ["Jupiter"] },
      { points: 100, prompt: "Welcher Planet ist bekannt f\xFCr sein auff\xE4lliges Ringsystem?", answer: "Saturn", acceptedAnswers: ["Saturn"] },
      { points: 100, prompt: "Welcher Planet in unserem Sonnensystem hei\xDFt \u201Eder Rote Planet\u201C?", answer: "Mars", acceptedAnswers: ["Mars"] },
      { points: 100, prompt: "Wie hei\xDFt unsere eigene Galaxie?", answer: "Milchstra\xDFe", acceptedAnswers: ["Milchstra\xDFe", "Milchstrasse"] },
      // 200 PTS
      { points: 200, prompt: "Welcher Planet liegt der Sonne am n\xE4chsten?", answer: "Merkur", acceptedAnswers: ["Merkur", "Mercury"] },
      { points: 200, prompt: "Welcher Planet wird wegen seiner dicken Atmosph\xE4re auch \u201EAbendstern\u201C genannt?", answer: "Venus", acceptedAnswers: ["Venus"] },
      { points: 200, prompt: "Wie hei\xDFt die gro\xDFe Raumstation, die die Erde umkreist?", answer: "ISS", acceptedAnswers: ["ISS", "Internationale Raumstation", "International Space Station"] },
      { points: 200, prompt: "Wer war der erste Mensch, der den Mond betrat?", answer: "Neil Armstrong", acceptedAnswers: ["Neil Armstrong", "Armstrong"] },
      { points: 200, prompt: "Wer war 1961 der erste Mensch im Weltall?", answer: "Juri Gagarin", acceptedAnswers: ["Juri Gagarin", "Gagarin"] },
      { points: 200, prompt: "Welcher Planet hat die weiteste Umlaufbahn unter den acht Planeten?", answer: "Neptun", acceptedAnswers: ["Neptun", "Neptune"] },
      // 300 PTS
      { points: 300, prompt: "Wie nennt man die Grenze um ein Schwarzes Loch, ab der nicht einmal Licht entkommt?", answer: "Ereignishorizont", acceptedAnswers: ["Ereignishorizont"] },
      { points: 300, prompt: "Wie hei\xDFt der h\xF6chste bekannte Vulkan im Sonnensystem (auf dem Mars)?", answer: "Olympus Mons", acceptedAnswers: ["Olympus Mons"] },
      { points: 300, prompt: "Wie hei\xDFt unsere n\xE4chstgelegene gro\xDFe Nachbargalaxie?", answer: "Andromedagalaxie", acceptedAnswers: ["Andromedagalaxie", "Andromeda"] },
      { points: 300, prompt: "Wie viele Minuten braucht das Licht ungef\xE4hr von der Sonne bis zur Erde?", answer: "8", acceptedAnswers: ["8", "acht", "8 minuten", "circa 8"] },
      { points: 300, prompt: "Wie hei\xDFt der gr\xF6\xDFte Mond des Planeten Saturn mit einer dichten Atmosph\xE4re?", answer: "Titan", acceptedAnswers: ["Titan"] },
      { points: 300, prompt: "Welches ber\xFChmte Weltraumteleskop wurde im Dezember 2021 als Nachfolger von Hubble gestartet?", answer: "James-Webb-Teleskop", acceptedAnswers: ["James-Webb-Teleskop", "James Webb", "JWST"] },
      // 500 PTS
      { points: 500, prompt: "Wie hei\xDFt der uns am n\xE4chsten gelegene Stern au\xDFerhalb unseres Sonnensystems?", answer: "Proxima Centauri", acceptedAnswers: ["Proxima Centauri"] },
      { points: 500, prompt: "Wie hei\xDFt die gigantische hypothetische Kugelschale aus Kometenkernen ganz au\xDFen um unser Sonnensystem?", answer: "Oortsche Wolke", acceptedAnswers: ["Oortsche Wolke", "Oort-Wolke"] },
      { points: 500, prompt: "Wie hei\xDFt die eisige Region jenseits der Neptunbahn, in der auch Pluto liegt?", answer: "Kuiperg\xFCrtel", acceptedAnswers: ["Kuiperg\xFCrtel", "Kuiperguertel"] },
      { points: 500, prompt: "Wie hei\xDFt der gr\xF6\xDFte Mond im gesamten Sonnensystem (ein Mond des Jupiter)?", answer: "Ganymed", acceptedAnswers: ["Ganymed", "Ganymede"] },
      { points: 500, prompt: "Wie nennt man eine gewaltige Explosion am Lebensende eines massereichen Sterns?", answer: "Supernova", acceptedAnswers: ["Supernova"] },
      { points: 500, prompt: "Wie hei\xDFt die Einheit, die dem mittleren Abstand zwischen Erde und Sonne entspricht?", answer: "Astronomische Einheit", acceptedAnswers: ["Astronomische Einheit", "AE", "AU"] }
    ]
  },
  {
    id: "cat_mythologie",
    name: "Mythologie & Legenden",
    questions: [
      // 100 PTS
      { points: 100, prompt: "Wie hei\xDFt der griechische G\xF6ttervater, der Blitze schleudert?", answer: "Zeus", acceptedAnswers: ["Zeus"] },
      { points: 100, prompt: "Wie hei\xDFt der nordische Donnergott mit dem Hammer Mj\xF6lnir?", answer: "Thor", acceptedAnswers: ["Thor"] },
      { points: 100, prompt: "Auf welchem Berg wohnten die olympischen G\xF6tter in der griechischen Mythologie?", answer: "Olymp", acceptedAnswers: ["Olymp", "Der Olymp"] },
      { points: 100, prompt: "Welches Fabelwesen besteht aus einem Pferd mit einem Horn auf der Stirn?", answer: "Einhorn", acceptedAnswers: ["Einhorn"] },
      { points: 100, prompt: "Wie hei\xDFt der griechische Gott des Meeres mit dem Dreizack?", answer: "Poseidon", acceptedAnswers: ["Poseidon"] },
      { points: 100, prompt: "Wie hei\xDFt der r\xF6mische Gott der Liebe mit Pfeil und Bogen?", answer: "Amor", acceptedAnswers: ["Amor", "Cupido"] },
      // 200 PTS
      { points: 200, prompt: "Welches Ungeheuer in der griechischen Sage verwandelte Menschen durch ihren Blick in Stein?", answer: "Medusa", acceptedAnswers: ["Medusa"] },
      { points: 200, prompt: "Wie hei\xDFt der oberste Gott in der nordischen Mythologie (Vater von Thor)?", answer: "Odin", acceptedAnswers: ["Odin", "Wotan"] },
      { points: 200, prompt: "Wie hei\xDFt das gefl\xFCgelte Pferd aus der griechischen Mythologie?", answer: "Pegasus", acceptedAnswers: ["Pegasus", "Pegasos"] },
      { points: 200, prompt: "Wie hie\xDF das legend\xE4re Schwert von K\xF6nig Artus?", answer: "Excalibur", acceptedAnswers: ["Excalibur"] },
      { points: 200, prompt: "Welcher Vogel steigt in der Sage aus seiner eigenen Asche wieder auf?", answer: "Ph\xF6nix", acceptedAnswers: ["Ph\xF6nix", "Phoenix", "Phoinix"] },
      { points: 200, prompt: "Wie hei\xDFt das riesige Mischwesen mit Stierkopf und Menschenk\xF6rper im Labyrinth von Kreta?", answer: "Minotaurus", acceptedAnswers: ["Minotaurus"] },
      // 300 PTS
      { points: 300, prompt: "Wie hei\xDFt der dreik\xF6pfige Hund, der den Eingang zur Unterwelt bewacht?", answer: "Zerberus", acceptedAnswers: ["Zerberus", "Kerberos", "Cerberus"] },
      { points: 300, prompt: "Wie hie\xDF der F\xE4hrmann, der die Seelen \xFCber den Fluss Styx in die Unterwelt brachte?", answer: "Charon", acceptedAnswers: ["Charon"] },
      { points: 300, prompt: "Welcher Titan stahl den G\xF6ttern das Feuer, um es den Menschen zu schenken?", answer: "Prometheus", acceptedAnswers: ["Prometheus"] },
      { points: 300, prompt: "Wie hei\xDFt der Weltenbaum in der nordischen Mythologie?", answer: "Yggdrasil", acceptedAnswers: ["Yggdrasil"] },
      { points: 300, prompt: "Wie hei\xDFt der \xE4gyptische schakalk\xF6pfige Gott der Einbalsamierung?", answer: "Anubis", acceptedAnswers: ["Anubis"] },
      { points: 300, prompt: "Welcher griechische Held flog der Sonne zu nah, bis das Wachs seiner Fl\xFCgel schmolz?", answer: "Ikarus", acceptedAnswers: ["Ikarus"] },
      // 500 PTS
      { points: 500, prompt: "Wie hei\xDFen die beiden Raben des nordischen Gottes Odin?", answer: "Hugin und Munin", acceptedAnswers: ["Hugin und Munin", "Hugin & Munin"] },
      { points: 500, prompt: "Wie hei\xDFt der gewaltige Wolf der nordischen Mythologie, der zu Ragnar\xF6k Odin verschlingt?", answer: "Fenriswolf", acceptedAnswers: ["Fenriswolf", "Fenrir"] },
      { points: 500, prompt: "Wie hei\xDFt der Drache, der an den Wurzeln des Weltenbaums Yggdrasil nagt?", answer: "Nidh\xF6ggr", acceptedAnswers: ["Nidh\xF6ggr", "Nidhoeggr", "Nidhogg"] },
      { points: 500, prompt: "Welche trojanische Seherin war dazu verflucht, dass niemand ihren wahren Prophezeiungen glaubte?", answer: "Kassandra", acceptedAnswers: ["Kassandra", "Cassandra"] },
      { points: 500, prompt: "Wie hei\xDFt der K\xF6nig aus der griechischen Sage, der in der Unterwelt ewigen Hunger und Durst litt?", answer: "Tantalus", acceptedAnswers: ["Tantalus", "Tantalos"] },
      { points: 500, prompt: "Wie hei\xDFt die Br\xFCcke aus Regenbogen, die in der nordischen Mythologie die Menschenwelt mit Asgard verbindet?", answer: "Bifr\xF6st", acceptedAnswers: ["Bifr\xF6st", "Bifroest", "Bifrost"] }
    ]
  },
  {
    id: "cat_marken",
    name: "Marken & Wirtschaft",
    questions: [
      // 100 PTS
      { points: 100, prompt: "Welche bekannte Getr\xE4nkemarke hat eine rote Dose mit wei\xDFer Schreibschrift?", answer: "Coca-Cola", acceptedAnswers: ["Coca-Cola", "Coca Cola", "Coke"] },
      { points: 100, prompt: "Welches Obst ist das Logo des Technikkonzerns Apple?", answer: "Apfel", acceptedAnswers: ["Apfel", "Angebissener Apfel"] },
      { points: 100, prompt: "Welches schwedische M\xF6belhaus ist bekannt f\xFCr blaue und gelbe Farben und Hotdogs?", answer: "IKEA", acceptedAnswers: ["IKEA"] },
      { points: 100, prompt: "Welche Sportmarke hat den Slogan \u201EJust Do It\u201C?", answer: "Nike", acceptedAnswers: ["Nike"] },
      { points: 100, prompt: "Welche Fast-Food-Kette hat ein goldenes \u201EM\u201C als Logo?", answer: "McDonald\u2019s", acceptedAnswers: ["McDonald\u2019s", "McDonalds", "Mc Donalds"] },
      { points: 100, prompt: "Wie hei\xDFt die europ\xE4ische Gemeinschaftsw\xE4hrung in Deutschland und Frankreich?", answer: "Euro", acceptedAnswers: ["Euro"] },
      // 200 PTS
      { points: 200, prompt: "Aus welchem Land stammt die Sportmarke Adidas?", answer: "Deutschland", acceptedAnswers: ["Deutschland"] },
      { points: 200, prompt: "Welcher bekannte Online-H\xE4ndler startete 1994 als Buchladen?", answer: "Amazon", acceptedAnswers: ["Amazon"] },
      { points: 200, prompt: "Aus welchem Land stammt der Spielzeughersteller LEGO?", answer: "D\xE4nemark", acceptedAnswers: ["D\xE4nemark", "Daenemark"] },
      { points: 200, prompt: "Welcher Konzern besitzt die Marken Instagram und WhatsApp?", answer: "Meta", acceptedAnswers: ["Meta", "Facebook", "Meta Platforms"] },
      { points: 200, prompt: "In welchem US-Bundesstaat liegt das ber\xFChmte \u201ESilicon Valley\u201C?", answer: "Kalifornien", acceptedAnswers: ["Kalifornien", "California"] },
      { points: 200, prompt: "Wie hei\xDFt die weltweit \xE4lteste bekannte Kryptow\xE4hrung, die 2009 startete?", answer: "Bitcoin", acceptedAnswers: ["Bitcoin", "BTC"] },
      // 300 PTS
      { points: 300, prompt: "In welcher deutschen Stadt befindet sich die Europ\xE4ische Zentralbank (EZB)?", answer: "Frankfurt am Main", acceptedAnswers: ["Frankfurt am Main", "Frankfurt"] },
      { points: 300, prompt: "Wie hei\xDFt der bekannte deutsche Aktienindex der 40 gr\xF6\xDFten B\xF6rsenunternehmen?", answer: "DAX", acceptedAnswers: ["DAX", "Deutscher Aktienindex"] },
      { points: 300, prompt: "Wof\xFCr steht \u201EBIP\u201C in der Wirtschaft?", answer: "Bruttoinlandsprodukt", acceptedAnswers: ["Bruttoinlandsprodukt"] },
      { points: 300, prompt: "Aus welchem Land stammt der Konzern Samsung?", answer: "S\xFCdkorea", acceptedAnswers: ["S\xFCdkorea", "Suedkorea", "Korea"] },
      { points: 300, prompt: "Wie hei\xDFt der US-Aktienindex der 500 gr\xF6\xDFten b\xF6rsennotierten US-Unternehmen?", answer: "S&P 500", acceptedAnswers: ["S&P 500", "SP 500", "S&P500"] },
      { points: 300, prompt: "In welcher Stadt steht die ber\xFChmte New York Stock Exchange (NYSE)?", answer: "New York", acceptedAnswers: ["New York", "New York City", "Manhattan"] },
      // 500 PTS
      { points: 500, prompt: "Wie hie\xDF der schwedische Gr\xFCnder des M\xF6belhauses IKEA?", answer: "Ingvar Kamprad", acceptedAnswers: ["Ingvar Kamprad", "Kamprad"] },
      { points: 500, prompt: "Aus dem Namen welches Gr\xFCnders und welcher Stadt entstand der Markenname \u201EHaribo\u201C?", answer: "Hans Riegel Bonn", acceptedAnswers: ["Hans Riegel Bonn", "Hans Riegel"] },
      { points: 500, prompt: "In welchem Jahr wurde der japanische Konzern Nintendo urspr\xFCnglich als Spielkartenhersteller gegr\xFCndet?", answer: "1889", acceptedAnswers: ["1889"] },
      { points: 500, prompt: "In welchem europ\xE4ischen Land sitzt der weltweit f\xFChrende Lithografiemaschinen-Hersteller ASML?", answer: "Niederlande", acceptedAnswers: ["Niederlande", "Holland"] },
      { points: 500, prompt: "Wie nennt man einen Markt, auf dem es nur einen einzigen Anbieter gibt?", answer: "Monopol", acceptedAnswers: ["Monopol"] },
      { points: 500, prompt: "Wie hei\xDFt die gr\xF6\xDFte B\xF6rse Deutschlands im Frankfurter Stadtzentrum?", answer: "Frankfurter Wertpapierb\xF6rse", acceptedAnswers: ["Frankfurter Wertpapierb\xF6rse", "Xetra", "Deutsche B\xF6rse", "B\xF6rse Frankfurt"] }
    ]
  },
  {
    id: "cat_autos",
    name: "Autos & Verkehr",
    questions: [
      // 100 PTS
      { points: 100, prompt: "Wie viele R\xE4der hat ein normales Pkw-Auto im Stra\xDFenverkehr?", answer: "4", acceptedAnswers: ["4", "vier"] },
      { points: 100, prompt: "Welche deutsche Automarke tr\xE4gt einen Stern als Logo?", answer: "Mercedes-Benz", acceptedAnswers: ["Mercedes-Benz", "Mercedes", "Daimler"] },
      { points: 100, prompt: "Welche Farbe hat ein klassisches Stoppschild im Stra\xDFenverkehr?", answer: "Rot", acceptedAnswers: ["Rot"] },
      { points: 100, prompt: "Welche Automarke tr\xE4gt vier ineinander verschlungene Ringe?", answer: "Audi", acceptedAnswers: ["Audi"] },
      { points: 100, prompt: "Aus welchem Land stammt die Sportwagenmarke Ferrari?", answer: "Italien", acceptedAnswers: ["Italien"] },
      { points: 100, prompt: "Welche E-Automarke wird von Elon Musk geleitet?", answer: "Tesla", acceptedAnswers: ["Tesla"] },
      // 200 PTS
      { points: 200, prompt: "Wof\xFCr steht die Abk\xFCrzung \u201EBMW\u201C?", answer: "Bayerische Motoren Werke", acceptedAnswers: ["Bayerische Motoren Werke", "Bayrische Motoren Werke"] },
      { points: 200, prompt: "Aus welchem Land stammt der Autohersteller Toyota?", answer: "Japan", acceptedAnswers: ["Japan"] },
      { points: 200, prompt: "Aus welchem Land stammt die Automarke Volvo urspr\xFCnglich?", answer: "Schweden", acceptedAnswers: ["Schweden"] },
      { points: 200, prompt: "Wie hei\xDFt der weltbekannte Hochgeschwindigkeitszug in Japan?", answer: "Shinkansen", acceptedAnswers: ["Shinkansen"] },
      { points: 200, prompt: "In welcher deutschen Stadt liegt der Hauptsitz von Porsche?", answer: "Stuttgart", acceptedAnswers: ["Stuttgart"] },
      { points: 200, prompt: "Welches Land ist ber\xFChmt f\xFCr Autobahnen ohne generelles Tempolimit?", answer: "Deutschland", acceptedAnswers: ["Deutschland"] },
      // 300 PTS
      { points: 300, prompt: "Wie hei\xDFt die ber\xFChmteste Rennstrecke in Deutschland, bekannt als \u201EGr\xFCne H\xF6lle\u201C?", answer: "N\xFCrburgring", acceptedAnswers: ["N\xFCrburgring", "Nuerburgring", "Nordschleife"] },
      { points: 300, prompt: "Wof\xFCr steht die Abk\xFCrzung \u201EABS\u201C beim Auto?", answer: "Antiblockiersystem", acceptedAnswers: ["Antiblockiersystem"] },
      { points: 300, prompt: "Wof\xFCr steht die Abk\xFCrzung \u201EESP\u201C im Auto?", answer: "Elektronisches Stabilit\xE4tsprogramm", acceptedAnswers: ["Elektronisches Stabilit\xE4tsprogramm", "Elektronisches Stabilitaetsprogramm"] },
      { points: 300, prompt: "Wie hei\xDFt der l\xE4ngste Eisenbahntunnel der Welt (in der Schweiz)?", answer: "Gotthard-Basistunnel", acceptedAnswers: ["Gotthard-Basistunnel", "Gotthardtunnel", "Gotthard"] },
      { points: 300, prompt: "In welchem Land wird der ber\xFChmte Hochgeschwindigkeitszug TGV eingesetzt?", answer: "Frankreich", acceptedAnswers: ["Frankreich"] },
      { points: 300, prompt: "Welche Farbe hat ein normaler Bahn\xFCbergangs-Balken in Deutschland zusammen mit Rot?", answer: "Wei\xDF", acceptedAnswers: ["Wei\xDF", "Weiss"] },
      // 500 PTS
      { points: 500, prompt: "Welcher deutsche Ingenieur erfand den nach ihm benannten Kreiskolbenmotor?", answer: "Felix Wankel", acceptedAnswers: ["Felix Wankel", "Wankel"] },
      { points: 500, prompt: "Wie hie\xDF die Ehefrau von Carl Benz, die 1888 die erste \xDCberlandfahrt mit dem Auto von Mannheim nach Pforzheim unternahm?", answer: "Bertha Benz", acceptedAnswers: ["Bertha Benz"] },
      { points: 500, prompt: "Aus welchem Land stammt die Hypersportwagen-Manufaktur Koenigsegg?", answer: "Schweden", acceptedAnswers: ["Schweden"] },
      { points: 500, prompt: "Bei welcher italienischen Stadt befindet sich der historische Stammsitz von Ferrari (Maranello liegt in dieser Provinz)?", answer: "Modena", acceptedAnswers: ["Modena"] },
      { points: 500, prompt: "Wie hei\xDFt das ber\xFChmte 24-Stunden-Langstreckenrennen in Frankreich an der Sarthe?", answer: "Le Mans", acceptedAnswers: ["Le Mans", "24 Stunden von Le Mans"] },
      { points: 500, prompt: "Welcher schwedische Ingenieur entwickelte 1959 bei Volvo den modernen Dreipunkt-Sicherheitsgurt?", answer: "Nils Bohlin", acceptedAnswers: ["Nils Bohlin", "Bohlin"] }
    ]
  },
  {
    id: "cat_hauptstaedte",
    name: "Hauptst\xE4dte der Welt",
    questions: [
      // 100 PTS
      { points: 100, prompt: "Wie hei\xDFt die Hauptstadt von Deutschland?", answer: "Berlin", acceptedAnswers: ["Berlin"] },
      { points: 100, prompt: "Wie hei\xDFt die Hauptstadt von Italien?", answer: "Rom", acceptedAnswers: ["Rom", "Rome"] },
      { points: 100, prompt: "Wie hei\xDFt die Hauptstadt von Spanien?", answer: "Madrid", acceptedAnswers: ["Madrid"] },
      { points: 100, prompt: "Wie hei\xDFt die Hauptstadt von \xD6sterreich?", answer: "Wien", acceptedAnswers: ["Wien", "Vienna"] },
      { points: 100, prompt: "Wie hei\xDFt die Hauptstadt von Griechenland?", answer: "Athen", acceptedAnswers: ["Athen", "Athens"] },
      { points: 100, prompt: "Wie hei\xDFt die Hauptstadt der Niederlande?", answer: "Amsterdam", acceptedAnswers: ["Amsterdam"] },
      // 200 PTS
      { points: 200, prompt: "Wie hei\xDFt die Hauptstadt von Japan?", answer: "Tokio", acceptedAnswers: ["Tokio", "Tokyo"] },
      { points: 200, prompt: "Wie hei\xDFt die Hauptstadt von Portugal?", answer: "Lissabon", acceptedAnswers: ["Lissabon", "Lisboa"] },
      { points: 200, prompt: "Wie hei\xDFt die Hauptstadt von Schweden?", answer: "Stockholm", acceptedAnswers: ["Stockholm"] },
      { points: 200, prompt: "Wie hei\xDFt die Hauptstadt von \xC4gypten?", answer: "Kairo", acceptedAnswers: ["Kairo", "Cairo"] },
      { points: 200, prompt: "Wie hei\xDFt die Hauptstadt von Polen?", answer: "Warschau", acceptedAnswers: ["Warschau", "Warsaw"] },
      { points: 200, prompt: "Wie hei\xDFt die Hauptstadt von D\xE4nemark?", answer: "Kopenhagen", acceptedAnswers: ["Kopenhagen", "Copenhagen"] },
      // 300 PTS
      { points: 300, prompt: "Wie hei\xDFt die Hauptstadt von Kanada?", answer: "Ottawa", acceptedAnswers: ["Ottawa"] },
      { points: 300, prompt: "Wie hei\xDFt die Hauptstadt von Brasilien?", answer: "Bras\xEDlia", acceptedAnswers: ["Bras\xEDlia", "Brasilia"] },
      { points: 300, prompt: "Wie hei\xDFt die Hauptstadt von S\xFCdkorea?", answer: "Seoul", acceptedAnswers: ["Seoul"] },
      { points: 300, prompt: "Wie hei\xDFt die Hauptstadt von Thailand?", answer: "Bangkok", acceptedAnswers: ["Bangkok", "Krung Thep"] },
      { points: 300, prompt: "Wie hei\xDFt die Hauptstadt der T\xFCrkei?", answer: "Ankara", acceptedAnswers: ["Ankara"] },
      { points: 300, prompt: "Wie hei\xDFt die Hauptstadt von Island?", answer: "Reykjav\xEDk", acceptedAnswers: ["Reykjav\xEDk", "Reykjavik"] },
      // 500 PTS – Echte Hauptstadt-Experten
      { points: 500, prompt: "Wie hei\xDFt die Hauptstadt der Mongolei?", answer: "Ulaanbaatar", acceptedAnswers: ["Ulaanbaatar", "Ulan-Bator", "Ulan Bator"] },
      { points: 500, prompt: "Wie hei\xDFt die offizielle Hauptstadt von Myanmar (seit 2005)?", answer: "Naypyidaw", acceptedAnswers: ["Naypyidaw", "Nay Pyi Taw"] },
      { points: 500, prompt: "Wie hei\xDFt die offizielle Hauptstadt von Tansania (nicht Daressalam)?", answer: "Dodoma", acceptedAnswers: ["Dodoma"] },
      { points: 500, prompt: "Wie hei\xDFt die Hauptstadt von Burkina Faso?", answer: "Ouagadougou", acceptedAnswers: ["Ouagadougou"] },
      { points: 500, prompt: "Wie hei\xDFt die Hauptstadt von Bhutan?", answer: "Thimphu", acceptedAnswers: ["Thimphu"] },
      { points: 500, prompt: "Wie hei\xDFt die offizielle Hauptstadt der Elfenbeink\xFCste (nicht Abidjan)?", answer: "Yamoussoukro", acceptedAnswers: ["Yamoussoukro"] }
    ]
  },
  {
    id: "cat_mc_mix",
    name: "Multiple Choice Mix",
    questions: [
      // 100 PTS
      { points: 100, prompt: "Welcher Planet wird auch der \u201ERote Planet\u201C genannt?", options: ["Mars", "Venus", "Jupiter", "Merkur"], answer: "Mars", acceptedAnswers: ["Mars"] },
      { points: 100, prompt: "Wie viele Tage hat ein normales Schaltjahr?", options: ["366", "365", "364", "367"], answer: "366", acceptedAnswers: ["366"] },
      { points: 100, prompt: "Aus welchem Land kommt die Speise Sushi urspr\xFCnglich?", options: ["Japan", "China", "Thailand", "S\xFCdkorea"], answer: "Japan", acceptedAnswers: ["Japan"] },
      { points: 100, prompt: "Welche Farbe entsteht, wenn man Blau und Gelb mischt?", options: ["Gr\xFCn", "Violett", "Orange", "Braun"], answer: "Gr\xFCn", acceptedAnswers: ["Gr\xFCn", "Gruen"] },
      { points: 100, prompt: "Wie viele Spieler einer Fu\xDFballmannschaft stehen regul\xE4r gleichzeitig auf dem Feld?", options: ["11", "9", "10", "12"], answer: "11", acceptedAnswers: ["11"] },
      { points: 100, prompt: "In welcher Stadt steht das ber\xFChmte Kolosseum?", options: ["Rom", "Athen", "Neapel", "Verona"], answer: "Rom", acceptedAnswers: ["Rom"] },
      // 200 PTS
      { points: 200, prompt: "Welches Instrument hat 88 Tasten?", options: ["Klavier", "Akkordeon", "Cembalo", "Orgel"], answer: "Klavier", acceptedAnswers: ["Klavier"] },
      { points: 200, prompt: "Wie hei\xDFt das gr\xF6\xDFte S\xE4ugetier der Erde?", options: ["Blauwal", "Afrikanischer Elefant", "Orca", "Pottwal"], answer: "Blauwal", acceptedAnswers: ["Blauwal"] },
      { points: 200, prompt: "Wie viele Bundesl\xE4nder hat Deutschland?", options: ["16", "14", "15", "17"], answer: "16", acceptedAnswers: ["16"] },
      { points: 200, prompt: "Welche Sprache wird in Brasilien haupts\xE4chlich gesprochen?", options: ["Portugiesisch", "Spanisch", "Franz\xF6sisch", "Italienisch"], answer: "Portugiesisch", acceptedAnswers: ["Portugiesisch"] },
      { points: 200, prompt: "Welcher Maler schnitt sich der Legende nach einen Teil seines Ohrs ab?", options: ["Vincent van Gogh", "Pablo Picasso", "Claude Monet", "Salvador Dal\xED"], answer: "Vincent van Gogh", acceptedAnswers: ["Vincent van Gogh", "Van Gogh"] },
      { points: 200, prompt: "Wie hei\xDFt der kleinste Staat der Welt nach Fl\xE4che?", options: ["Vatikanstadt", "Monaco", "Nauru", "San Marino"], answer: "Vatikanstadt", acceptedAnswers: ["Vatikanstadt", "Vatikan"] },
      // 300 PTS
      { points: 300, prompt: "Welches chemische Element hat das Symbol \u201EAu\u201C?", options: ["Gold", "Silber", "Aluminium", "Argon"], answer: "Gold", acceptedAnswers: ["Gold"] },
      { points: 300, prompt: "Welches Land erfand den Papiergeldschein als erstes?", options: ["China", "\xC4gypten", "Griechenland", "Italien"], answer: "China", acceptedAnswers: ["China"] },
      { points: 300, prompt: "Welcher Ozean ist der fl\xE4chenm\xE4\xDFig kleinste der Erde?", options: ["Arktischer Ozean", "Indischer Ozean", "Atlantik", "S\xFCdlicher Ozean"], answer: "Arktischer Ozean", acceptedAnswers: ["Arktischer Ozean"] },
      { points: 300, prompt: "Wer schrieb den Roman \u201E1984\u201C?", options: ["George Orwell", "Aldous Huxley", "Ray Bradbury", "J. R. R. Tolkien"], answer: "George Orwell", acceptedAnswers: ["George Orwell", "Orwell"] },
      { points: 300, prompt: "Welches Land besitzt die meisten Zeitzonen (inklusive \xDCberseegebiete)?", options: ["Frankreich", "Russland", "USA", "China"], answer: "Frankreich", acceptedAnswers: ["Frankreich"] },
      { points: 300, prompt: "Wie hei\xDFt die Hauptstadt von Neuseeland?", options: ["Wellington", "Auckland", "Christchurch", "Canberra"], answer: "Wellington", acceptedAnswers: ["Wellington"] },
      // 500 PTS – Anspruchsvolle MC-Fragen
      { points: 500, prompt: "Welches ist das \xE4lteste noch durchgehend genutzte Parlament der Welt (Althing)?", options: ["Island", "Gro\xDFbritannien", "San Marino", "Griechenland"], answer: "Island", acceptedAnswers: ["Island"] },
      { points: 500, prompt: "Welcher Staat liegt auf den Kontinenten Europa und Asien \u2013 mit einer Hauptstadt in Asien?", options: ["T\xFCrkei", "\xC4gypten", "Kasachstan", "Russland"], answer: "T\xFCrkei", acceptedAnswers: ["T\xFCrkei"] },
      { points: 500, prompt: "In welchem Land befindet sich die antike Inkastadt Machu Picchu?", options: ["Peru", "Bolivien", "Ecuador", "Chile"], answer: "Peru", acceptedAnswers: ["Peru"] },
      { points: 500, prompt: "Welche Sprache hat weltweit die zweitmeisten Muttersprachler nach Mandarin-Chinesisch?", options: ["Spanisch", "Englisch", "Hindi", "Arabisch"], answer: "Spanisch", acceptedAnswers: ["Spanisch"] },
      { points: 500, prompt: "Welcher Komponist schrieb die ber\xFChmte \u201EMondscheinsonate\u201C?", options: ["Ludwig van Beethoven", "Wolfgang Amadeus Mozart", "Fr\xE9d\xE9ric Chopin", "Franz Liszt"], answer: "Ludwig van Beethoven", acceptedAnswers: ["Ludwig van Beethoven", "Beethoven"] },
      { points: 500, prompt: "Welches afrikanische Land wurde nie dauerhaft von einer europ\xE4ischen Macht kolonialisiert?", options: ["\xC4thiopien", "Kenia", "Ghana", "Senegal"], answer: "\xC4thiopien", acceptedAnswers: ["\xC4thiopien"] }
    ]
  },
  {
    id: "cat_mc_wissen",
    name: "Multiple Choice: Wissen",
    questions: [
      // 100 PTS
      { points: 100, prompt: "Wie lautet die chemische Formel von Wasser?", options: ["H2O", "CO2", "O2", "NaCl"], answer: "H2O", acceptedAnswers: ["H2O"] },
      { points: 100, prompt: "Welches Organ pumpt Blut durch den menschlichen K\xF6rper?", options: ["Herz", "Lunge", "Leber", "Niere"], answer: "Herz", acceptedAnswers: ["Herz"] },
      { points: 100, prompt: "In welcher Einheit wird elektrische Spannung gemessen?", options: ["Volt", "Watt", "Ampere", "Ohm"], answer: "Volt", acceptedAnswers: ["Volt"] },
      { points: 100, prompt: "Wie viele Kontinente unterscheidet man im deutschsprachigen Raum meistens?", options: ["7", "5", "6", "8"], answer: "7", acceptedAnswers: ["7"] },
      { points: 100, prompt: "Wie hei\xDFt das gr\xF6\xDFte Organ des Menschen?", options: ["Haut", "Leber", "Darm", "Gehirn"], answer: "Haut", acceptedAnswers: ["Haut"] },
      { points: 100, prompt: "Welcher Planet hat das ausgepr\xE4gteste Ringsystem?", options: ["Saturn", "Jupiter", "Uranus", "Neptun"], answer: "Saturn", acceptedAnswers: ["Saturn"] },
      // 200 PTS
      { points: 200, prompt: "Welches Gas macht den gr\xF6\xDFten Teil der Erdatmosph\xE4re aus?", options: ["Stickstoff", "Sauerstoff", "Kohlendioxid", "Argon"], answer: "Stickstoff", acceptedAnswers: ["Stickstoff"] },
      { points: 200, prompt: "Wer formulierte die Relativit\xE4tstheorie?", options: ["Albert Einstein", "Isaac Newton", "Galileo Galilei", "Stephen Hawking"], answer: "Albert Einstein", acceptedAnswers: ["Albert Einstein"] },
      { points: 200, prompt: "In welchem Jahr fiel die Berliner Mauer?", options: ["1989", "1987", "1990", "1991"], answer: "1989", acceptedAnswers: ["1989"] },
      { points: 200, prompt: "Welches Element hat die Ordnungszahl 1 im Periodensystem?", options: ["Wasserstoff", "Helium", "Sauerstoff", "Kohlenstoff"], answer: "Wasserstoff", acceptedAnswers: ["Wasserstoff"] },
      { points: 200, prompt: "Welches Vitamin bildet die Haut mithilfe von Sonnenlicht?", options: ["Vitamin D", "Vitamin C", "Vitamin B12", "Vitamin A"], answer: "Vitamin D", acceptedAnswers: ["Vitamin D"] },
      { points: 200, prompt: "Welches Metall ist bei Raumtemperatur fl\xFCssig?", options: ["Quecksilber", "Blei", "Zinn", "Gallium"], answer: "Quecksilber", acceptedAnswers: ["Quecksilber"] },
      // 300 PTS
      { points: 300, prompt: "Welcher Knochen ist der l\xE4ngste im menschlichen K\xF6rper?", options: ["Oberschenkelknochen", "Oberarmknochen", "Schienbein", "Wirbels\xE4ule"], answer: "Oberschenkelknochen", acceptedAnswers: ["Oberschenkelknochen", "Femur"] },
      { points: 300, prompt: "Wie schnell ist das Licht im Vakuum ungef\xE4hr?", options: ["300.000 km/s", "150.000 km/s", "30.000 km/s", "1.000.000 km/s"], answer: "300.000 km/s", acceptedAnswers: ["300.000 km/s"] },
      { points: 300, prompt: "Wer entdeckte 1928 zuf\xE4llig das Penicillin?", options: ["Alexander Fleming", "Louis Pasteur", "Robert Koch", "Marie Curie"], answer: "Alexander Fleming", acceptedAnswers: ["Alexander Fleming"] },
      { points: 300, prompt: "In welcher Stadt fand die erste moderne Olympiade 1896 statt?", options: ["Athen", "Paris", "London", "Rom"], answer: "Athen", acceptedAnswers: ["Athen"] },
      { points: 300, prompt: "Wie nennt man die Einheit f\xFCr elektrische Stromst\xE4rke?", options: ["Ampere", "Watt", "Ohm", "Joule"], answer: "Ampere", acceptedAnswers: ["Ampere"] },
      { points: 300, prompt: "Welcher Blutbestandteil ist haupts\xE4chlich f\xFCr den Sauerstofftransport zust\xE4ndig?", options: ["Erythrozyten", "Leukozyten", "Thrombozyten", "Plasma"], answer: "Erythrozyten", acceptedAnswers: ["Erythrozyten"] },
      // 500 PTS – Anspruchsvolles Fachwissen
      { points: 500, prompt: "Welches chemische Symbol steht im Periodensystem f\xFCr das Element Wolfram?", options: ["W", "Wo", "Wf", "Wr"], answer: "W", acceptedAnswers: ["W"] },
      { points: 500, prompt: "Wie hei\xDFt die offizielle Hauptstadt von Myanmar?", options: ["Naypyidaw", "Rangun", "Mandalay", "Vientiane"], answer: "Naypyidaw", acceptedAnswers: ["Naypyidaw"] },
      { points: 500, prompt: "Wer entdeckte 1895 die nach ihm benannten X-Strahlen (R\xF6ntgenstrahlung)?", options: ["Wilhelm Conrad R\xF6ntgen", "Max Planck", "Robert Koch", "Heinrich Hertz"], answer: "Wilhelm Conrad R\xF6ntgen", acceptedAnswers: ["Wilhelm Conrad R\xF6ntgen", "R\xF6ntgen"] },
      { points: 500, prompt: "Welche SI-Einheit misst die elektrische Kapazit\xE4t?", options: ["Farad", "Henry", "Tesla", "Weber"], answer: "Farad", acceptedAnswers: ["Farad"] },
      { points: 500, prompt: "Welcher Planet unseres Sonnensystems rotiert r\xFCckl\xE4ufig (entgegen dem Drehsinn der meisten anderen)?", options: ["Venus", "Mars", "Merkur", "Neptun"], answer: "Venus", acceptedAnswers: ["Venus"] },
      { points: 500, prompt: "In welchem Jahr wurde in England die Magna Carta unterzeichnet?", options: ["1215", "1066", "1348", "1415"], answer: "1215", acceptedAnswers: ["1215"] }
    ]
  },
  {
    id: "cat_koerper",
    name: "K\xF6rper & Gesundheit",
    questions: [
      // 100 PTS
      { points: 100, prompt: "Wie viele Sinne werden klassischerweise beim Menschen gez\xE4hlt?", answer: "5", acceptedAnswers: ["5", "f\xFCnf", "fuenf"] },
      { points: 100, prompt: "Welches Organ filtert Schadstoffe wie Alkohol aus dem Blut?", answer: "Leber", acceptedAnswers: ["Leber", "Die Leber"] },
      { points: 100, prompt: "Wie viele Milchz\xE4hne hat ein Kleinkind in der Regel insgesamt?", answer: "20", acceptedAnswers: ["20", "zwanzig"] },
      { points: 100, prompt: "Wie viele Kammern hat das menschliche Herz?", answer: "4", acceptedAnswers: ["4", "vier"] },
      { points: 100, prompt: "Welcher N\xE4hrstoff liefert pro Gramm am meisten Energie?", answer: "Fett", acceptedAnswers: ["Fett", "Fette"] },
      { points: 100, prompt: "Welche Farbe haben rote Blutk\xF6rperchen wegen des H\xE4moglobins?", answer: "Rot", acceptedAnswers: ["Rot"] },
      // 200 PTS
      { points: 200, prompt: "Wie viele Knochen besitzt ein erwachsener Mensch ungef\xE4hr?", answer: "206", acceptedAnswers: ["206"] },
      { points: 200, prompt: "In welchem Organ wird Insulin produziert?", answer: "Bauchspeicheldr\xFCse", acceptedAnswers: ["Bauchspeicheldr\xFCse", "Bauchspeicheldruese", "Pankreas"] },
      { points: 200, prompt: "Welcher Muskel liegt unterhalb der Lunge und ist wichtig f\xFCr die Atmung?", answer: "Zwerchfell", acceptedAnswers: ["Zwerchfell", "Diaphragma"] },
      { points: 200, prompt: "Wie nennt man die Kraftwerke der menschlichen Zellen?", answer: "Mitochondrien", acceptedAnswers: ["Mitochondrien", "Mitochondrium"] },
      { points: 200, prompt: "Welche Sehne ist die kr\xE4ftigste im menschlichen K\xF6rper?", answer: "Achillessehne", acceptedAnswers: ["Achillessehne"] },
      { points: 200, prompt: "Wie hei\xDFt das Pigment, das Haut und Haaren ihre Farbe gibt?", answer: "Melanin", acceptedAnswers: ["Melanin"] },
      // 300 PTS
      { points: 300, prompt: "Welche Blutgruppe gilt als Universalspender f\xFCr rote Blutk\xF6rperchen?", answer: "0 negativ", acceptedAnswers: ["0 negativ", "O negativ", "0-", "O-", "Null negativ"] },
      { points: 300, prompt: "Wie nennt man die wei\xDFen Blutk\xF6rperchen im Fachbegriff?", answer: "Leukozyten", acceptedAnswers: ["Leukozyten"] },
      { points: 300, prompt: "Wie hei\xDFt das kleinste Kn\xF6chelchen im menschlichen K\xF6rper?", answer: "Steigb\xFCgel", acceptedAnswers: ["Steigb\xFCgel", "Steigbuegel", "Stapes"] },
      { points: 300, prompt: "Wie hei\xDFt der l\xE4ngste Nerv im menschlichen K\xF6rper?", answer: "Ischiasnerv", acceptedAnswers: ["Ischiasnerv", "Ischias", "Nervus ischiadicus"] },
      { points: 300, prompt: "Wie nennt man die Blutpl\xE4ttchen, die f\xFCr die Blutgerinnung wichtig sind?", answer: "Thrombozyten", acceptedAnswers: ["Thrombozyten"] },
      { points: 300, prompt: "Wie hei\xDFt das \xE4u\xDFerste harte Gewebe, das unsere Zahnkronen bedeckt?", answer: "Zahnschmelz", acceptedAnswers: ["Zahnschmelz"] },
      // 500 PTS – Medizinisches Expertenwissen
      { points: 500, prompt: "Wie hei\xDFt der nat\xFCrliche elektrische Taktgeber des Herzens im rechten Vorhof?", answer: "Sinusknoten", acceptedAnswers: ["Sinusknoten"] },
      { points: 500, prompt: "Welches Hormon (abgek\xFCrzt EPO) regt vor allem in den Nieren die Bildung roter Blutk\xF6rperchen an?", answer: "Erythropoetin", acceptedAnswers: ["Erythropoetin", "EPO"] },
      { points: 500, prompt: "Wie nennt man die gro\xDFe Nervenfaserbr\xFCcke, die die linke und rechte Gro\xDFhirnh\xE4lfte verbindet?", answer: "Balken", acceptedAnswers: ["Balken", "Corpus callosum"] },
      { points: 500, prompt: "Wie hei\xDFt die gro\xDFe Umschaltstation im Zwischenhirn, durch die fast alle Sinnesreize laufen?", answer: "Thalamus", acceptedAnswers: ["Thalamus"] },
      { points: 500, prompt: "Wie hei\xDFt das Enzym im Speichel, das St\xE4rke in kleinere Zucker spaltet?", answer: "Amylase", acceptedAnswers: ["Amylase", "Ptyalin"] },
      { points: 500, prompt: "Wie nennt man die sch\xFCtzende H\xFClle aus Fettgewebe, die viele Nervenfasern elektrisch isoliert?", answer: "Myelinscheide", acceptedAnswers: ["Myelinscheide", "Myelin"] }
    ]
  },
  {
    id: "cat_erfindungen",
    name: "Erfindungen & Rekorde",
    questions: [
      // 100 PTS
      { points: 100, prompt: "Wer erfand den modernen Buchdruck mit beweglichen Lettern in Europa?", answer: "Johannes Gutenberg", acceptedAnswers: ["Johannes Gutenberg", "Gutenberg"] },
      { points: 100, prompt: "Wie hei\xDFt das derzeit h\xF6chste Geb\xE4ude der Welt in Dubai?", answer: "Burj Khalifa", acceptedAnswers: ["Burj Khalifa", "Burdsch Chalifa"] },
      { points: 100, prompt: "Welche Firma entwickelte das erste iPhone?", answer: "Apple", acceptedAnswers: ["Apple"] },
      { points: 100, prompt: "Welcher Erfinder lie\xDF die kommerziell erfolgreiche Gl\xFChlampe patentieren?", answer: "Thomas Edison", acceptedAnswers: ["Thomas Edison", "Thomas Alva Edison", "Edison"] },
      { points: 100, prompt: "Welches Geb\xE4ude in Indien gilt als ber\xFChmtestes Mausoleum aus wei\xDFem Marmor?", answer: "Taj Mahal", acceptedAnswers: ["Taj Mahal", "Tadsch Mahal"] },
      { points: 100, prompt: "Wie hei\xDFt das gr\xF6\xDFte bekannte Tier, das je auf der Erde gelebt hat?", answer: "Blauwal", acceptedAnswers: ["Blauwal"] },
      // 200 PTS
      { points: 200, prompt: "Wer gilt als Erfinder des Automobils mit Verbrennungsmotor (1886)?", answer: "Carl Benz", acceptedAnswers: ["Carl Benz", "Karl Benz", "Benz"] },
      { points: 200, prompt: "Wie hei\xDFt der schnellste Vogel der Welt im Sturzflug?", answer: "Wanderfalke", acceptedAnswers: ["Wanderfalke"] },
      { points: 200, prompt: "Wer meldete 1876 das Telefon in den USA erfolgreich zum Patent an?", answer: "Alexander Graham Bell", acceptedAnswers: ["Alexander Graham Bell", "Bell"] },
      { points: 200, prompt: "In welchem Land wurde das Dynamit von Alfred Nobel erfunden?", answer: "Schweden", acceptedAnswers: ["Schweden"] },
      { points: 200, prompt: "Welches Land er\xF6ffnete 1964 den ersten Hochgeschwindigkeitszug \u201EShinkansen\u201C?", answer: "Japan", acceptedAnswers: ["Japan"] },
      { points: 200, prompt: "Welches Unternehmen stellte 1981 den ersten erfolgreichen Massenmarkt-PC vor?", answer: "IBM", acceptedAnswers: ["IBM"] },
      // 300 PTS
      { points: 300, prompt: "Wer erfand 1989 am CERN das World Wide Web?", answer: "Tim Berners-Lee", acceptedAnswers: ["Tim Berners-Lee", "Berners-Lee"] },
      { points: 300, prompt: "Wie hei\xDFt der l\xE4ngste Tunnel der Welt (f\xFCr Eisenbahnverkehr)?", answer: "Gotthard-Basistunnel", acceptedAnswers: ["Gotthard-Basistunnel", "Gotthardtunnel", "Gotthard"] },
      { points: 300, prompt: "Wer erfand 1817 in Mannheim die erste Laufmaschine (Vorl\xE4ufer des Fahrrads)?", answer: "Karl Drais", acceptedAnswers: ["Karl Drais", "Drais", "Karl von Drais"] },
      { points: 300, prompt: "In welchem Jahr entdeckte Wilhelm Conrad R\xF6ntgen die R\xF6ntgenstrahlung?", answer: "1895", acceptedAnswers: ["1895"] },
      { points: 300, prompt: "Wie hei\xDFt das tiefste jemals von Menschen gebohrte Loch auf der russischen Halbinsel Kola?", answer: "Kola-Bohrung", acceptedAnswers: ["Kola-Bohrung", "\xDCbertiefe Bohrung Kola", "SG-3"] },
      { points: 300, prompt: "Welches Br\xFCderpaar unternahm 1903 den ersten gesteuerten Motorflug der Geschichte?", answer: "Gebr\xFCder Wright", acceptedAnswers: ["Gebr\xFCder Wright", "Wright", "Orville und Wilbur Wright"] },
      // 500 PTS – Tiefere Technik- & Rekordgeschichte
      { points: 500, prompt: "Wie hei\xDFt der antike griechische Zahnrad-Mechanismus, der als \xE4ltester Analogrechner der Welt gilt?", answer: "Antikythera-Mechanismus", acceptedAnswers: ["Antikythera-Mechanismus", "Mechanismus von Antikythera"] },
      { points: 500, prompt: "In welchem Jahr f\xFChrte Konrad Zuse seinen programmgesteuerten Rechner Z3 offiziell vor?", answer: "1941", acceptedAnswers: ["1941"] },
      { points: 500, prompt: "Wer entwickelte 1796 durch Versuche mit Kuhpocken die erste moderne Impfung?", answer: "Edward Jenner", acceptedAnswers: ["Edward Jenner", "Jenner"] },
      { points: 500, prompt: "Wie hie\xDF das Schiff, mit dem 1911 Roald Amundsens Team zur Eroberung des S\xFCdpols reiste?", answer: "Fram", acceptedAnswers: ["Fram"] },
      { points: 500, prompt: "Welcher deutsche Ingenieur lie\xDF sich 1892 den nach ihm benannten Selbstz\xFCndungsmotor patentieren?", answer: "Rudolf Diesel", acceptedAnswers: ["Rudolf Diesel", "Diesel"] },
      { points: 500, prompt: "Wie hei\xDFt die l\xE4ngste H\xE4ngebr\xFCcke der Welt (Stand 2022, in der T\xFCrkei \xFCber den Dardanellen)?", answer: "1915 \xC7anakkale-Br\xFCcke", acceptedAnswers: ["1915 \xC7anakkale-Br\xFCcke", "Canakkale-Br\xFCcke", "\xC7anakkale-Br\xFCcke", "1915 Canakkale"] }
    ]
  },
  {
    id: "cat_internet",
    name: "Gaming & Internetkultur",
    questions: [
      // 100 PTS
      { points: 100, prompt: "Welches Videospiel besteht fast vollst\xE4ndig aus Bl\xF6cken und wurde von Mojang entwickelt?", answer: "Minecraft", acceptedAnswers: ["Minecraft"] },
      { points: 100, prompt: "Welche Videoplattform geh\xF6rt zu Google?", answer: "YouTube", acceptedAnswers: ["YouTube", "Youtube"] },
      { points: 100, prompt: "Welches Battle-Royale-Spiel von Epic Games wurde durch den \u201EBus\u201C bekannt?", answer: "Fortnite", acceptedAnswers: ["Fortnite"] },
      { points: 100, prompt: "Wie hei\xDFt die Streaming-Plattform mit lila Logo, die besonders f\xFCrs Gaming bekannt ist?", answer: "Twitch", acceptedAnswers: ["Twitch"] },
      { points: 100, prompt: "In welchem Spiel suchen Spieler auf einem Raumschiff nach den \u201EImpostors\u201C?", answer: "Among Us", acceptedAnswers: ["Among Us"] },
      { points: 100, prompt: "Wie hei\xDFt die allererste erfolgreiche Konsole von Sony?", answer: "PlayStation", acceptedAnswers: ["PlayStation", "PS1", "PlayStation 1"] },
      // 200 PTS
      { points: 200, prompt: "Wof\xFCr steht die Gaming-Abk\xFCrzung \u201EAFK\u201C?", answer: "Away From Keyboard", acceptedAnswers: ["Away From Keyboard", "Nicht an der Tastatur", "Weg von der Tastatur"] },
      { points: 200, prompt: "Wof\xFCr steht die Gamer-Abk\xFCrzung \u201ENPC\u201C?", answer: "Non-Player Character", acceptedAnswers: ["Non-Player Character", "Non Playable Character", "Nicht-Spieler-Charakter"] },
      { points: 200, prompt: "Welcher Fehlercode im Web bedeutet \u201ESeite nicht gefunden\u201C?", answer: "404", acceptedAnswers: ["404", "Error 404"] },
      { points: 200, prompt: "Wie hei\xDFt der Protagonist der \u201EThe Witcher\u201C-Spielereihe?", answer: "Geralt von Riva", acceptedAnswers: ["Geralt von Riva", "Geralt", "Geralt of Rivia"] },
      { points: 200, prompt: "Wie hei\xDFt die fiktive Stadt, in der GTA V spielt?", answer: "Los Santos", acceptedAnswers: ["Los Santos"] },
      { points: 200, prompt: "Welches Studio entwickelte \u201EGrand Theft Auto V\u201C und \u201ERed Dead Redemption 2\u201C?", answer: "Rockstar Games", acceptedAnswers: ["Rockstar Games", "Rockstar"] },
      // 300 PTS
      { points: 300, prompt: "Wer erfand das Puzzle-Spiel \u201ETetris\u201C im Jahr 1984?", answer: "Alexei Paschitnow", acceptedAnswers: ["Alexei Paschitnow", "Alexey Pajitnov", "Paschitnow", "Pajitnov"] },
      { points: 300, prompt: "Wie hei\xDFt der ber\xFChmte japanische Spieleentwickler hinter Mario, Zelda und Donkey Kong?", answer: "Shigeru Miyamoto", acceptedAnswers: ["Shigeru Miyamoto", "Miyamoto"] },
      { points: 300, prompt: "Welcher HTTP-Statuscode bedeutet umgangssprachlich \u201EAlles okay\u201C?", answer: "200", acceptedAnswers: ["200"] },
      { points: 300, prompt: "In welchem Spiel k\xE4mpft man im Modus \u201ELeague\u201C auf der Karte \u201EKluft der Beschw\xF6rer\u201C?", answer: "League of Legends", acceptedAnswers: ["League of Legends", "LoL"] },
      { points: 300, prompt: "Wie hei\xDFt das legend\xE4re Valve-Spiel mit der Portal-Gun und der KI GLaDOS?", answer: "Portal", acceptedAnswers: ["Portal", "Portal 2"] },
      { points: 300, prompt: "Welches Studio entwickelte \u201EElden Ring\u201C und \u201EDark Souls\u201C?", answer: "FromSoftware", acceptedAnswers: ["FromSoftware", "From Software"] },
      // 500 PTS – Nerd- & Retro-Experten
      { points: 500, prompt: "Welcher scherzhafte HTTP-Statuscode lautet offiziell \u201EI\u2019m a teapot\u201C?", answer: "418", acceptedAnswers: ["418"] },
      { points: 500, prompt: "Wie hie\xDF die allererste kommerzielle Heim-Spielkonsole der Welt aus dem Jahr 1972?", answer: "Magnavox Odyssey", acceptedAnswers: ["Magnavox Odyssey", "Odyssey"] },
      { points: 500, prompt: "Welcher Programmierer war federf\xFChrend an den 3D-Engines von \u201EDoom\u201C und \u201EQuake\u201C beteiligt?", answer: "John Carmack", acceptedAnswers: ["John Carmack", "Carmack"] },
      { points: 500, prompt: "Wie hei\xDFt das 1995 in Japan erschienene Rollenspiel von Square mit Zeitreisen, entworfen vom \u201EDream Team\u201C?", answer: "Chrono Trigger", acceptedAnswers: ["Chrono Trigger"] },
      { points: 500, prompt: "Wie hei\xDFt die ber\xFChmte Cheat-Kombination \u201Eoben, oben, unten, unten, links, rechts, links, rechts, B, A\u201C?", answer: "Konami-Code", acceptedAnswers: ["Konami-Code", "Konami Code"] },
      { points: 500, prompt: "Wie hei\xDFt der fiktive Virus bzw. die Plage in \u201EThe Last of Us\u201C, die auf einem realen Pilz basiert?", answer: "Cordyceps", acceptedAnswers: ["Cordyceps"] }
    ]
  }
];
function buildSeedRecords() {
  const now = (/* @__PURE__ */ new Date()).toISOString();
  const categories = [];
  const questions = [];
  SEED_DATA.forEach((spec, idx) => {
    categories.push({
      id: spec.id,
      name: spec.name,
      order: idx,
      createdAt: now
    });
    spec.questions.forEach((q, qIdx) => {
      questions.push({
        id: `q_${spec.id}_${q.points}_${qIdx}`,
        categoryId: spec.id,
        points: q.points,
        prompt: q.prompt,
        answer: q.answer,
        acceptedAnswers: q.acceptedAnswers,
        ...q.options && q.options.length >= 2 ? { options: q.options } : {},
        ...q.flagCode ? { flagCode: q.flagCode } : {},
        ...q.imageUrl ? { imageUrl: q.imageUrl } : {},
        createdAt: now
      });
    });
  });
  return { categories, questions };
}

// lib/utils.ts
import crypto from "node:crypto";
function hashPassword(password) {
  return new Promise((resolve, reject) => {
    const salt = crypto.randomBytes(16).toString("hex");
    crypto.scrypt(password, salt, 64, (err, derivedKey) => {
      if (err) reject(err);
      else resolve(`${salt}:${derivedKey.toString("hex")}`);
    });
  });
}
function verifyPassword(password, storedHash) {
  return new Promise((resolve, reject) => {
    const parts = storedHash.split(":");
    if (parts.length !== 2) return resolve(false);
    const [salt, keyHex] = parts;
    if (!salt || !keyHex) return resolve(false);
    crypto.scrypt(password, salt, 64, (err, derivedKey) => {
      if (err) return reject(err);
      const keyBuf = Buffer.from(keyHex, "hex");
      if (keyBuf.length !== derivedKey.length) return resolve(false);
      resolve(crypto.timingSafeEqual(keyBuf, derivedKey));
    });
  });
}
function generateSessionToken() {
  return crypto.randomBytes(32).toString("base64url");
}
function hashSessionToken(token) {
  return crypto.createHash("sha256").update(token).digest("hex");
}
function generateId(prefix) {
  return `${prefix}_${crypto.randomBytes(6).toString("hex")}`;
}
function generateRoomCode() {
  const digits = "0123456789";
  let code = "";
  for (let i = 0; i < 6; i++) {
    code += digits[crypto.randomInt(0, digits.length)];
  }
  return code;
}
function normalizeAnswer(raw) {
  return raw.trim().toLowerCase().replace(/ä/g, "ae").replace(/ö/g, "oe").replace(/ü/g, "ue").replace(/ß/g, "ss").replace(/[„“"'`´.,!?;:()\[\]{}\-_/\\]/g, " ").replace(/\s+/g, " ").trim().replace(/^(der|die|das|ein|eine|einer|eines|dem|den|the|a|an)\s+/i, "").trim();
}
function levenshteinDistance(a, b) {
  if (a === b) return 0;
  if (!a.length) return b.length;
  if (!b.length) return a.length;
  const prev = new Array(b.length + 1);
  const curr = new Array(b.length + 1);
  for (let j = 0; j <= b.length; j++) prev[j] = j;
  for (let i = 1; i <= a.length; i++) {
    curr[0] = i;
    const chA = a.charCodeAt(i - 1);
    for (let j = 1; j <= b.length; j++) {
      const cost = chA === b.charCodeAt(j - 1) ? 0 : 1;
      curr[j] = Math.min(prev[j] + 1, curr[j - 1] + 1, prev[j - 1] + cost);
    }
    for (let j = 0; j <= b.length; j++) prev[j] = curr[j];
  }
  return prev[b.length];
}
function isFuzzyMatch(sub, cand) {
  if (sub === cand) return true;
  if (/^\d+$/.test(cand) || /^\d+$/.test(sub)) return false;
  const maxLen = Math.max(sub.length, cand.length);
  const minLen = Math.min(sub.length, cand.length);
  if (cand.length <= 3 || minLen <= 2) return false;
  const maxDist = cand.length <= 6 ? 1 : cand.length <= 11 ? 2 : Math.min(3, Math.floor(cand.length * 0.2));
  if (maxLen - minLen > maxDist) return false;
  return levenshteinDistance(sub, cand) <= maxDist;
}
function isAnswerMatch(submitted, acceptedAnswers, primaryAnswer) {
  const normSub = normalizeAnswer(submitted);
  if (!normSub) return false;
  const candidates = [primaryAnswer, ...acceptedAnswers].map((a) => normalizeAnswer(a)).filter(Boolean);
  for (const cand of candidates) {
    if (normSub === cand) return true;
  }
  const compactSub = normSub.replace(/\s+/g, "");
  for (const cand of candidates) {
    const compactCand = cand.replace(/\s+/g, "");
    if (compactSub === compactCand) return true;
  }
  for (const cand of candidates) {
    if (isFuzzyMatch(normSub, cand)) return true;
    const compactCand = cand.replace(/\s+/g, "");
    if (compactSub !== normSub || compactCand !== cand) {
      if (isFuzzyMatch(compactSub, compactCand)) return true;
    }
  }
  return false;
}
function parseCookieHeader(header) {
  const cookies = {};
  if (!header) return cookies;
  const pairs = header.split(";");
  for (const pair of pairs) {
    const eq = pair.indexOf("=");
    if (eq === -1) continue;
    const key = pair.slice(0, eq).trim();
    const val = pair.slice(eq + 1).trim();
    if (key) {
      try {
        cookies[key] = decodeURIComponent(val);
      } catch {
        cookies[key] = val;
      }
    }
  }
  return cookies;
}
function sanitizeString(val, maxLen) {
  if (typeof val !== "string") return "";
  return val.trim().slice(0, maxLen);
}

// lib/db.ts
var KEY_USERS = "qd:users";
var KEY_USERNAMES = "qd:usernames";
var KEY_AVATARS = "qd:avatars";
var KEY_REPORTS = "qd:reports";
var KEY_CATEGORIES = "qd:categories";
var KEY_QUESTIONS = "qd:questions";
var KEY_QUESTION_USAGE = "qd:question_usage";
var KEY_QUESTION_USAGE_SEQ = "qd:question_usage_seq";
var KEY_STATS = "qd:stats";
var KEY_MATCHES = "qd:matches";
var KEY_AUDIT = "qd:audit_log";
var KEY_SEEDED = "qd:seeded";
var KEY_SEED_VERSION = "qd:seed_version";
var KEY_MANAGER_CLAIMED = "qd:admin_claimed";
var sessionKey = (tokenHash) => `qd:session:${tokenHash}`;
function emptyUserStats() {
  return {
    gamesPlayed: 0,
    gamesWon: 0,
    totalPoints: 0,
    highScore: 0,
    questionsCorrect: 0,
    questionsWrong: 0,
    stealsWon: 0,
    challengesWon: 0,
    challengesLost: 0,
    updatedAt: null
  };
}
var SESSION_TTL_SECONDS = 60 * 60 * 24 * 30;
function parseRecord(raw) {
  if (!raw) return null;
  if (typeof raw === "string") {
    try {
      return JSON.parse(raw);
    } catch {
      return null;
    }
  }
  return raw;
}
function getActiveBanInfo(u) {
  if (u.usernameLower === FOUNDER_USERNAME_LOWER) {
    return { banned: false, permanent: false, until: null, reason: null };
  }
  if (u.permanentlyBanned) {
    return {
      banned: true,
      permanent: true,
      until: null,
      reason: u.banReason ?? "Permanente Sperre durch das Moderationsteam."
    };
  }
  if (u.bannedUntil) {
    const untilMs = Date.parse(u.bannedUntil);
    if (Number.isFinite(untilMs) && untilMs > Date.now()) {
      return {
        banned: true,
        permanent: false,
        until: u.bannedUntil,
        reason: u.banReason ?? "Tempor\xE4re Sperre durch das Moderationsteam."
      };
    }
  }
  return { banned: false, permanent: false, until: null, reason: null };
}
function toPublicUser(u) {
  const role = resolveEffectiveRole(u.username, u.role, u.isAdmin);
  const ban = getActiveBanInfo(u);
  const avatarVersion = u.avatarVersion ?? 0;
  return {
    id: u.id,
    name: u.name,
    username: u.username,
    role,
    isAdmin: isStaffRole(role),
    avatarUrl: u.hasAvatar && avatarVersion > 0 ? `/api/avatars/${encodeURIComponent(u.id)}?v=${avatarVersion}` : null,
    warnings: Array.isArray(u.warnings) ? u.warnings : [],
    bannedUntil: ban.until,
    permanentlyBanned: ban.permanent,
    banReason: ban.banned ? ban.reason : null,
    createdAt: u.createdAt
  };
}
var RedisDatabase = class {
  async ensureSeeded() {
    const store = getStore();
    const currentVersion = await store.get(KEY_SEED_VERSION);
    if (String(currentVersion ?? "") === SEED_VERSION) return;
    const [existingCatsRaw, existingQsRaw] = await Promise.all([
      store.hgetall(KEY_CATEGORIES),
      store.hgetall(KEY_QUESTIONS)
    ]);
    const existingCats = existingCatsRaw ?? {};
    const existingQs = existingQsRaw ?? {};
    const seeded = buildSeedRecords();
    const catMap = {};
    for (const c of seeded.categories) {
      const existing = existingCats[c.id];
      catMap[c.id] = existing ? { ...c, order: existing.order, createdAt: existing.createdAt } : c;
    }
    const seededQIds = new Set(seeded.questions.map((q) => q.id));
    const qMap = {};
    for (const q of seeded.questions) {
      const existing = existingQs[q.id];
      qMap[q.id] = existing ? { ...q, createdAt: existing.createdAt } : q;
    }
    const staleSeedQIds = Object.keys(existingQs).filter(
      (id) => id.startsWith("q_cat_") && !seededQIds.has(id)
    );
    const tasks = [];
    if (Object.keys(catMap).length > 0) {
      tasks.push(store.hset(KEY_CATEGORIES, catMap));
    }
    if (Object.keys(qMap).length > 0) {
      tasks.push(store.hset(KEY_QUESTIONS, qMap));
    }
    if (staleSeedQIds.length > 0) {
      tasks.push(store.hdel(KEY_QUESTIONS, ...staleSeedQIds));
      tasks.push(store.hdel(KEY_QUESTION_USAGE, ...staleSeedQIds));
    }
    tasks.push(store.set(KEY_SEEDED, "1"));
    tasks.push(store.set(KEY_SEED_VERSION, SEED_VERSION));
    await Promise.all(tasks);
  }
  // --- Users ---
  async createUser(name, username, password) {
    await this.ensureSeeded();
    const store = getStore();
    const usernameLower = username.toLowerCase();
    const existingId = await store.hget(KEY_USERNAMES, usernameLower);
    if (existingId) {
      throw new Error("USERNAME_EXISTS");
    }
    const passwordHash = await hashPassword(password);
    let role = "user";
    if (usernameLower === FOUNDER_USERNAME_LOWER) {
      role = "founder";
    } else {
      const claimedFirst = await store.set(KEY_MANAGER_CLAIMED, "1", { nx: true });
      if (claimedFirst === "OK") {
        role = "manager";
      }
    }
    const user = {
      id: generateId("usr"),
      name,
      username,
      usernameLower,
      passwordHash,
      role,
      isAdmin: isStaffRole(role),
      avatarVersion: 0,
      hasAvatar: false,
      warnings: [],
      bannedUntil: null,
      permanentlyBanned: false,
      banReason: null,
      sessionEpoch: 1,
      createdAt: (/* @__PURE__ */ new Date()).toISOString()
    };
    await store.hset(KEY_USERS, { [user.id]: user });
    await store.hset(KEY_USERNAMES, { [usernameLower]: user.id });
    return toPublicUser(user);
  }
  async getUserByUsername(username) {
    const store = getStore();
    const userId = await store.hget(KEY_USERNAMES, username.toLowerCase());
    if (!userId) return null;
    return this.getUserById(userId);
  }
  async getUserById(id) {
    const store = getStore();
    const raw = await store.hget(KEY_USERS, id);
    return parseRecord(raw);
  }
  async listStoredUsers() {
    const store = getStore();
    const all = await store.hgetall(KEY_USERS);
    if (!all) return [];
    const list = [];
    for (const v of Object.values(all)) {
      const parsed = parseRecord(v);
      if (parsed) list.push(parsed);
    }
    return list.sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  }
  async listPublicUsers() {
    const users = await this.listStoredUsers();
    return users.map(toPublicUser);
  }
  async hasAdminUser() {
    const users = await this.listStoredUsers();
    return users.some((u) => isStaffRole(resolveEffectiveRole(u.username, u.role, u.isAdmin)));
  }
  toPublic(u) {
    return toPublicUser(u);
  }
  async updateUserProfile(userId, updates) {
    const store = getStore();
    const user = await this.getUserById(userId);
    if (!user) return null;
    if (updates.name !== void 0) user.name = updates.name;
    if (updates.newPassword) {
      user.passwordHash = await hashPassword(updates.newPassword);
    }
    user.role = resolveEffectiveRole(user.username, user.role, user.isAdmin);
    user.isAdmin = isStaffRole(user.role);
    await store.hset(KEY_USERS, { [user.id]: user });
    return toPublicUser(user);
  }
  async setUserAvatar(userId, mime, base64) {
    const store = getStore();
    const user = await this.getUserById(userId);
    if (!user) return null;
    await store.hset(KEY_AVATARS, { [userId]: { mime, base64 } });
    user.hasAvatar = true;
    user.avatarVersion = (user.avatarVersion ?? 0) + 1;
    await store.hset(KEY_USERS, { [user.id]: user });
    return toPublicUser(user);
  }
  async removeUserAvatar(userId) {
    const store = getStore();
    const user = await this.getUserById(userId);
    if (!user) return null;
    await store.hdel(KEY_AVATARS, userId);
    user.hasAvatar = false;
    user.avatarVersion = (user.avatarVersion ?? 0) + 1;
    await store.hset(KEY_USERS, { [user.id]: user });
    return toPublicUser(user);
  }
  async getUserAvatar(userId) {
    const store = getStore();
    const raw = await store.hget(KEY_AVATARS, userId);
    return parseRecord(raw);
  }
  async acknowledgeWarnings(userId) {
    const store = getStore();
    const user = await this.getUserById(userId);
    if (!user) return null;
    user.warnings = (user.warnings ?? []).map((w) => ({ ...w, acknowledged: true }));
    await store.hset(KEY_USERS, { [user.id]: user });
    return toPublicUser(user);
  }
  async issueWarning(targetUserId, reason, issuedBy) {
    const store = getStore();
    const user = await this.getUserById(targetUserId);
    if (!user) return null;
    const warning = {
      id: generateId("warn"),
      reason,
      issuedBy,
      issuedAt: (/* @__PURE__ */ new Date()).toISOString(),
      acknowledged: false
    };
    user.warnings = [warning, ...user.warnings ?? []].slice(0, 20);
    await store.hset(KEY_USERS, { [user.id]: user });
    return toPublicUser(user);
  }
  async deleteWarning(targetUserId, warningId) {
    const store = getStore();
    const user = await this.getUserById(targetUserId);
    if (!user) return {};
    const existing = Array.isArray(user.warnings) ? user.warnings : [];
    const removed = existing.find((w) => w.id === warningId);
    if (!removed) return {};
    user.warnings = existing.filter((w) => w.id !== warningId);
    await store.hset(KEY_USERS, { [user.id]: user });
    return { user: toPublicUser(user), removed };
  }
  async applyBan(targetUserId, opts) {
    const store = getStore();
    const user = await this.getUserById(targetUserId);
    if (!user || user.usernameLower === FOUNDER_USERNAME_LOWER) return null;
    if (opts.permanent) {
      user.permanentlyBanned = true;
      user.bannedUntil = null;
    } else {
      const hours = Math.max(1, Math.min(24 * 365, opts.durationHours ?? 24));
      user.permanentlyBanned = false;
      user.bannedUntil = new Date(Date.now() + hours * 3600 * 1e3).toISOString();
    }
    user.banReason = opts.reason;
    user.sessionEpoch = (user.sessionEpoch ?? 1) + 1;
    await store.hset(KEY_USERS, { [user.id]: user });
    return toPublicUser(user);
  }
  async unbanUser(targetUserId) {
    const store = getStore();
    const user = await this.getUserById(targetUserId);
    if (!user) return null;
    user.permanentlyBanned = false;
    user.bannedUntil = null;
    user.banReason = null;
    await store.hset(KEY_USERS, { [user.id]: user });
    return toPublicUser(user);
  }
  async adminUpdateUser(targetUserId, updates) {
    const store = getStore();
    const user = await this.getUserById(targetUserId);
    if (!user) return { error: "NOT_FOUND" };
    if (updates.name !== void 0) user.name = updates.name;
    if (updates.role !== void 0) {
      if (user.usernameLower === FOUNDER_USERNAME_LOWER) {
        user.role = "founder";
      } else if (updates.role !== "founder") {
        user.role = updates.role;
      }
      user.role = resolveEffectiveRole(user.username, user.role, user.isAdmin);
      user.isAdmin = isStaffRole(user.role);
    }
    if (updates.newPassword) {
      user.passwordHash = await hashPassword(updates.newPassword);
      user.sessionEpoch = (user.sessionEpoch ?? 1) + 1;
    }
    if (updates.unban) {
      user.permanentlyBanned = false;
      user.bannedUntil = null;
      user.banReason = null;
    }
    await store.hset(KEY_USERS, { [user.id]: user });
    return { user: toPublicUser(user) };
  }
  async deleteUser(targetUserId) {
    const store = getStore();
    const user = await this.getUserById(targetUserId);
    if (!user) return { ok: false, error: "NOT_FOUND" };
    if (user.usernameLower === FOUNDER_USERNAME_LOWER) {
      return { ok: false, error: "PROTECTED_FOUNDER" };
    }
    await Promise.all([
      store.hdel(KEY_USERS, user.id),
      store.hdel(KEY_USERNAMES, user.usernameLower),
      store.hdel(KEY_AVATARS, user.id),
      store.hdel(KEY_STATS, user.id)
    ]);
    return { ok: true };
  }
  // --- Sessions ---
  async createSession(rawToken, userId) {
    const store = getStore();
    const user = await this.getUserById(userId);
    const tokenHash = hashSessionToken(rawToken);
    const session = {
      userId,
      sessionEpoch: user?.sessionEpoch ?? 1,
      createdAt: (/* @__PURE__ */ new Date()).toISOString()
    };
    await store.set(sessionKey(tokenHash), session, { ex: SESSION_TTL_SECONDS });
  }
  async getSessionState(rawToken) {
    if (!rawToken) return { user: null };
    const store = getStore();
    const tokenHash = hashSessionToken(rawToken);
    const raw = await store.get(sessionKey(tokenHash));
    const session = parseRecord(raw);
    if (!session?.userId) return { user: null };
    const user = await this.getUserById(session.userId);
    if (!user) return { user: null };
    const ban = getActiveBanInfo(user);
    if (ban.banned) {
      await store.del(sessionKey(tokenHash));
      return { user: null, bannedInfo: { permanent: ban.permanent, until: ban.until, reason: ban.reason } };
    }
    const currentEpoch = user.sessionEpoch ?? 1;
    if ((session.sessionEpoch ?? 1) !== currentEpoch) {
      await store.del(sessionKey(tokenHash));
      return { user: null };
    }
    return { user: toPublicUser(user) };
  }
  async getUserBySessionToken(rawToken) {
    const state = await this.getSessionState(rawToken);
    return state.user;
  }
  async deleteSession(rawToken) {
    if (!rawToken) return;
    const store = getStore();
    await store.del(sessionKey(hashSessionToken(rawToken)));
  }
  // --- Reports ---
  async createReport(input) {
    const store = getStore();
    const report = {
      id: generateId("rpt"),
      reporterUserId: input.reporter.id,
      reporterName: input.reporter.name,
      reporterUsername: input.reporter.username,
      reportedUserId: input.reported.id,
      reportedName: input.reported.name,
      reportedUsername: input.reported.username,
      reportedRole: input.reported.role,
      roomCode: input.roomCode,
      reason: input.reason,
      details: input.details,
      status: "open",
      resolutionNote: null,
      resolvedByName: null,
      resolvedByRole: null,
      resolvedAt: null,
      createdAt: (/* @__PURE__ */ new Date()).toISOString()
    };
    await store.hset(KEY_REPORTS, { [report.id]: report });
    return report;
  }
  async getReportById(id) {
    const store = getStore();
    const raw = await store.hget(KEY_REPORTS, id);
    return parseRecord(raw);
  }
  async listReports() {
    const store = getStore();
    const all = await store.hgetall(KEY_REPORTS);
    if (!all) return [];
    const list = [];
    for (const v of Object.values(all)) {
      const parsed = parseRecord(v);
      if (parsed) list.push(parsed);
    }
    return list.sort((a, b) => {
      if (a.status === "open" && b.status !== "open") return -1;
      if (a.status !== "open" && b.status === "open") return 1;
      return b.createdAt.localeCompare(a.createdAt);
    });
  }
  async countOpenReports() {
    const all = await this.listReports();
    return all.filter((r) => r.status === "open").length;
  }
  async markReportResolved(reportId, decision, resolver, note) {
    const store = getStore();
    const report = await this.getReportById(reportId);
    if (!report) return null;
    const statusMap = {
      dismiss: "dismissed",
      warn: "warned",
      temp_ban: "temp_ban",
      perm_ban: "perm_ban"
    };
    report.status = statusMap[decision];
    report.resolutionNote = note || null;
    report.resolvedByName = resolver.name;
    report.resolvedByRole = resolver.role;
    report.resolvedAt = (/* @__PURE__ */ new Date()).toISOString();
    await store.hset(KEY_REPORTS, { [report.id]: report });
    return report;
  }
  async deleteReport(reportId) {
    const store = getStore();
    const report = await this.getReportById(reportId);
    if (!report) return null;
    await store.hdel(KEY_REPORTS, reportId);
    return report;
  }
  // --- Categories ---
  async listCategories() {
    await this.ensureSeeded();
    const store = getStore();
    const all = await store.hgetall(KEY_CATEGORIES);
    if (!all) return [];
    const list = [];
    for (const v of Object.values(all)) {
      const parsed = parseRecord(v);
      if (parsed) list.push(parsed);
    }
    return list.sort((a, b) => a.order - b.order);
  }
  async createCategory(name) {
    const store = getStore();
    const existing = await this.listCategories();
    const maxOrder = existing.reduce((m, c) => Math.max(m, c.order), -1);
    const cat = {
      id: generateId("cat"),
      name,
      order: maxOrder + 1,
      createdAt: (/* @__PURE__ */ new Date()).toISOString()
    };
    await store.hset(KEY_CATEGORIES, { [cat.id]: cat });
    return cat;
  }
  async updateCategory(id, name) {
    const store = getStore();
    const raw = await store.hget(KEY_CATEGORIES, id);
    const cat = parseRecord(raw);
    if (!cat) return null;
    cat.name = name;
    await store.hset(KEY_CATEGORIES, { [cat.id]: cat });
    return cat;
  }
  async deleteCategory(id) {
    const store = getStore();
    const existing = await store.hget(KEY_CATEGORIES, id);
    if (!existing) return false;
    await store.hdel(KEY_CATEGORIES, id);
    const questions = await this.listQuestions();
    const toDelete = questions.filter((q) => q.categoryId === id).map((q) => q.id);
    if (toDelete.length > 0) {
      await store.hdel(KEY_QUESTIONS, ...toDelete);
    }
    return true;
  }
  // --- Questions ---
  async listQuestions() {
    await this.ensureSeeded();
    const store = getStore();
    const all = await store.hgetall(KEY_QUESTIONS);
    if (!all) return [];
    const list = [];
    for (const v of Object.values(all)) {
      const parsed = parseRecord(v);
      if (parsed) list.push(parsed);
    }
    return list;
  }
  async getQuestionsByCategory(categoryId) {
    const all = await this.listQuestions();
    return all.filter((q) => q.categoryId === categoryId);
  }
  async createQuestion(input) {
    const store = getStore();
    const cat = await store.hget(KEY_CATEGORIES, input.categoryId);
    if (!cat) return null;
    const deduped = Array.from(
      new Set([input.answer, ...input.acceptedAnswers].map((s) => s.trim()).filter(Boolean))
    );
    const cleanOptions = Array.isArray(input.options) ? Array.from(new Set(input.options.map((s) => s.trim()).filter(Boolean))).slice(0, 4) : [];
    const q = {
      id: generateId("q"),
      categoryId: input.categoryId,
      points: input.points,
      prompt: input.prompt,
      answer: input.answer,
      acceptedAnswers: deduped,
      ...cleanOptions.length >= 2 ? { options: cleanOptions } : {},
      ...input.flagCode ? { flagCode: input.flagCode } : {},
      ...input.imageUrl ? { imageUrl: input.imageUrl } : {},
      createdAt: (/* @__PURE__ */ new Date()).toISOString()
    };
    await store.hset(KEY_QUESTIONS, { [q.id]: q });
    return q;
  }
  async updateQuestion(id, input) {
    const store = getStore();
    const raw = await store.hget(KEY_QUESTIONS, id);
    const q = parseRecord(raw);
    if (!q) return null;
    if (input.categoryId !== void 0) {
      const cat = await store.hget(KEY_CATEGORIES, input.categoryId);
      if (!cat) return null;
      q.categoryId = input.categoryId;
    }
    if (input.points !== void 0) q.points = input.points;
    if (input.prompt !== void 0) q.prompt = input.prompt;
    if (input.answer !== void 0) q.answer = input.answer;
    if (input.acceptedAnswers !== void 0) {
      q.acceptedAnswers = Array.from(
        new Set([q.answer, ...input.acceptedAnswers].map((s) => s.trim()).filter(Boolean))
      );
    }
    if (input.options !== void 0) {
      const cleanOptions = Array.isArray(input.options) ? Array.from(new Set(input.options.map((s) => s.trim()).filter(Boolean))).slice(0, 4) : [];
      if (cleanOptions.length >= 2) q.options = cleanOptions;
      else delete q.options;
    }
    if (input.flagCode !== void 0) {
      if (input.flagCode) q.flagCode = input.flagCode;
      else delete q.flagCode;
    }
    if (input.imageUrl !== void 0) {
      if (input.imageUrl) q.imageUrl = input.imageUrl;
      else delete q.imageUrl;
    }
    await store.hset(KEY_QUESTIONS, { [q.id]: q });
    return q;
  }
  async deleteQuestion(id) {
    const store = getStore();
    const existing = await store.hget(KEY_QUESTIONS, id);
    if (!existing) return false;
    await Promise.all([
      store.hdel(KEY_QUESTIONS, id),
      store.hdel(KEY_QUESTION_USAGE, id)
    ]);
    return true;
  }
  async getQuestionUsageMap() {
    const store = getStore();
    const raw = await store.hgetall(KEY_QUESTION_USAGE);
    if (!raw) return {};
    const out = {};
    for (const [k, v] of Object.entries(raw)) {
      const n = Number(v);
      if (Number.isFinite(n) && n > 0) out[k] = n;
    }
    return out;
  }
  async markQuestionsUsed(ids, nowMs = Date.now()) {
    if (ids.length === 0) return;
    const store = getStore();
    const seq = await store.incr(KEY_QUESTION_USAGE_SEQ);
    const stamp = Math.max(nowMs, 1) * 1e3 + seq % 1e3;
    const map = {};
    for (const id of ids) {
      map[id] = stamp;
    }
    await store.hset(KEY_QUESTION_USAGE, map);
  }
  // --- Stats & Leaderboard ---
  async getUserStats(userId) {
    const store = getStore();
    const raw = await store.hget(KEY_STATS, userId);
    const parsed = parseRecord(raw);
    return parsed ? { ...emptyUserStats(), ...parsed } : emptyUserStats();
  }
  async incrementUserStats(userId, delta) {
    const store = getStore();
    const current = await this.getUserStats(userId);
    current.gamesPlayed += delta.gamesPlayed ?? 0;
    current.gamesWon += delta.gamesWon ?? 0;
    current.totalPoints += delta.totalPoints ?? 0;
    if (typeof delta.highScoreCandidate === "number" && delta.highScoreCandidate > current.highScore) {
      current.highScore = delta.highScoreCandidate;
    }
    current.questionsCorrect = Math.max(0, current.questionsCorrect + (delta.questionsCorrect ?? 0));
    current.questionsWrong = Math.max(0, current.questionsWrong + (delta.questionsWrong ?? 0));
    current.stealsWon += delta.stealsWon ?? 0;
    current.challengesWon += delta.challengesWon ?? 0;
    current.challengesLost += delta.challengesLost ?? 0;
    current.updatedAt = (/* @__PURE__ */ new Date()).toISOString();
    await store.hset(KEY_STATS, { [userId]: current });
  }
  async getLeaderboard(limit = 25) {
    const store = getStore();
    const [users, statsRaw] = await Promise.all([
      this.listStoredUsers(),
      store.hgetall(KEY_STATS)
    ]);
    const statsMap = statsRaw ?? {};
    const entries = [];
    for (const u of users) {
      const ban = getActiveBanInfo(u);
      if (ban.banned) continue;
      const rawStats = parseRecord(statsMap[u.id]);
      if (!rawStats) continue;
      const stats = { ...emptyUserStats(), ...rawStats };
      const totalAnswers = stats.questionsCorrect + stats.questionsWrong;
      if (stats.gamesPlayed === 0 && totalAnswers === 0) continue;
      const pub = toPublicUser(u);
      entries.push({
        userId: pub.id,
        name: pub.name,
        username: pub.username,
        role: pub.role,
        avatarUrl: pub.avatarUrl,
        gamesPlayed: stats.gamesPlayed,
        gamesWon: stats.gamesWon,
        winRate: stats.gamesPlayed > 0 ? Math.round(stats.gamesWon / stats.gamesPlayed * 100) : 0,
        totalPoints: stats.totalPoints,
        highScore: stats.highScore,
        questionsCorrect: stats.questionsCorrect,
        questionsWrong: stats.questionsWrong,
        accuracy: totalAnswers > 0 ? Math.round(stats.questionsCorrect / totalAnswers * 100) : 0,
        stealsWon: stats.stealsWon
      });
    }
    entries.sort((a, b) => {
      if (b.gamesWon !== a.gamesWon) return b.gamesWon - a.gamesWon;
      if (b.totalPoints !== a.totalPoints) return b.totalPoints - a.totalPoints;
      if (b.winRate !== a.winRate) return b.winRate - a.winRate;
      return b.accuracy - a.accuracy;
    });
    return entries.slice(0, limit);
  }
  // --- Match History ---
  async recordMatch(match) {
    const store = getStore();
    const existing = await this.listRecentMatches(40);
    const updated = [match, ...existing].slice(0, 40);
    await store.set(KEY_MATCHES, updated);
  }
  async listRecentMatches(limit = 20) {
    const store = getStore();
    const raw = await store.get(KEY_MATCHES);
    const parsed = parseRecord(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.slice(0, limit);
  }
  // --- Moderation Audit Log ---
  async addAuditLog(input) {
    const store = getStore();
    const existing = await this.listAuditLogs(80);
    const entry = {
      id: generateId("aud"),
      action: input.action,
      actorUserId: input.actor.id,
      actorName: input.actor.name,
      actorRole: input.actor.role,
      targetLabel: input.targetLabel.slice(0, 100),
      details: input.details.slice(0, 300),
      createdAt: (/* @__PURE__ */ new Date()).toISOString()
    };
    await store.set(KEY_AUDIT, [entry, ...existing].slice(0, 80));
  }
  async listAuditLogs(limit = 50) {
    const store = getStore();
    const raw = await store.get(KEY_AUDIT);
    const parsed = parseRecord(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.slice(0, limit);
  }
  // --- Question Bank Import / Export ---
  async exportQuestionBank() {
    const [categories, questions] = await Promise.all([
      this.listCategories(),
      this.listQuestions()
    ]);
    const catNameById = new Map(categories.map((c) => [c.id, c.name]));
    return {
      categories: categories.map((c) => ({ name: c.name })),
      questions: questions.map((q) => {
        const category = catNameById.get(q.categoryId);
        if (!category) return null;
        return {
          category,
          points: q.points,
          prompt: q.prompt,
          answer: q.answer,
          acceptedAnswers: q.acceptedAnswers,
          ...q.options && q.options.length >= 2 ? { options: q.options } : {},
          ...q.flagCode ? { flagCode: q.flagCode } : {},
          ...q.imageUrl ? { imageUrl: q.imageUrl } : {}
        };
      }).filter((item) => item !== null)
    };
  }
  async importQuestionBank(payload) {
    const existingCats = await this.listCategories();
    const existingQs = await this.listQuestions();
    const catByLower = /* @__PURE__ */ new Map();
    for (const c of existingCats) catByLower.set(c.name.trim().toLowerCase(), c);
    const existingSignatures = /* @__PURE__ */ new Set();
    for (const q of existingQs) {
      existingSignatures.add(`${q.categoryId}|${q.points}|${normalizeAnswer(q.prompt)}|${q.flagCode ?? ""}`);
    }
    let importedCategories = 0;
    let importedQuestions = 0;
    let skipped = 0;
    const rawCats = Array.isArray(payload.categories) ? payload.categories.slice(0, 60) : [];
    for (const rc of rawCats) {
      const name = typeof rc?.name === "string" ? rc.name.trim().slice(0, 40) : "";
      if (name.length < 2) continue;
      const lower = name.toLowerCase();
      if (!catByLower.has(lower)) {
        const created = await this.createCategory(name);
        catByLower.set(lower, created);
        importedCategories++;
      }
    }
    const validPoints = /* @__PURE__ */ new Set([100, 200, 300, 500]);
    const rawQs = Array.isArray(payload.questions) ? payload.questions.slice(0, 800) : [];
    for (const rq of rawQs) {
      const catName = typeof rq?.category === "string" ? rq.category.trim().slice(0, 40) : "";
      const points = Number(rq?.points);
      const prompt = typeof rq?.prompt === "string" ? rq.prompt.trim().slice(0, 300) : "";
      const answer = typeof rq?.answer === "string" ? rq.answer.trim().slice(0, 120) : "";
      if (catName.length < 2 || !validPoints.has(points) || prompt.length < 3 || answer.length < 1) {
        skipped++;
        continue;
      }
      const lower = catName.toLowerCase();
      let cat = catByLower.get(lower);
      if (!cat) {
        cat = await this.createCategory(catName);
        catByLower.set(lower, cat);
        importedCategories++;
      }
      const flagCode = typeof rq.flagCode === "string" && /^[a-z]{2}(-[a-z]{2,3})?$/i.test(rq.flagCode.trim()) ? rq.flagCode.trim().toLowerCase() : void 0;
      let imageUrl;
      if (typeof rq.imageUrl === "string" && rq.imageUrl.trim()) {
        const trimmedImg = rq.imageUrl.trim();
        if (trimmedImg.startsWith("/assets/")) {
          imageUrl = trimmedImg.slice(0, 400);
        } else {
          try {
            const parsed = new URL(trimmedImg);
            if (parsed.protocol === "https:") imageUrl = parsed.toString().slice(0, 400);
          } catch {
            imageUrl = void 0;
          }
        }
      }
      const sig = `${cat.id}|${points}|${normalizeAnswer(prompt)}|${flagCode ?? ""}`;
      if (existingSignatures.has(sig)) {
        skipped++;
        continue;
      }
      const acceptedAnswers = Array.isArray(rq.acceptedAnswers) ? rq.acceptedAnswers.filter((s) => typeof s === "string").map((s) => s.trim().slice(0, 120)).filter(Boolean).slice(0, 15) : [];
      const options = Array.isArray(rq.options) ? Array.from(
        new Set(
          rq.options.filter((s) => typeof s === "string").map((s) => s.trim().slice(0, 100)).filter(Boolean)
        )
      ).slice(0, 4) : void 0;
      const created = await this.createQuestion({
        categoryId: cat.id,
        points,
        prompt,
        answer,
        acceptedAnswers,
        options: options && options.length >= 2 ? options : void 0,
        flagCode,
        imageUrl
      });
      if (created) {
        existingSignatures.add(sig);
        importedQuestions++;
      } else {
        skipped++;
      }
    }
    return { importedCategories, importedQuestions, skipped };
  }
};
var db = new RedisDatabase();

// lib/gameManager.ts
var MAX_MEMBERS = 8;
var MAX_TEAM_SIZE = 4;
var ROOM_TTL_SECONDS = 60 * 60 * 24;
var BUZZ_WINDOW_MS = 12e3;
var RESOLVED_DISPLAY_MS = 3200;
var CHALLENGE_APPROVED_MS = 3800;
var CHALLENGE_REJECTED_MS = 2800;
var PRESENCE_STALE_MS = 12e3;
var CONNECTED_WINDOW_MS = 2e4;
var PUBLIC_ROOM_INACTIVE_MS = 5 * 60 * 1e3;
var STALE_ROOM_CLEANUP_MS = 2 * 60 * 60 * 1e3;
var roomKey = (code) => `qd:room:${code}`;
var ROOMS_INDEX_KEY = "qd:rooms_index";
var roomLockKey = (code) => `qd:lock:room:${code}`;
var userRoomKey = (userId) => `qd:user_room:${userId}`;
var buzzLockKey = (code, cellKey, attemptCount) => `qd:buzz:${code}:${cellKey}:${attemptCount}`;
function shuffleCopy(items) {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}
async function withRoomLock(code, fn) {
  const store = getStore();
  const key = roomLockKey(code);
  const token = generateId("lk");
  let acquired = false;
  for (let attempt = 0; attempt < 18; attempt++) {
    const ok = await store.set(key, token, { nx: true, ex: 5 });
    if (ok === "OK") {
      acquired = true;
      break;
    }
    const waitMs = 45 + Math.floor(Math.random() * 55);
    await new Promise((r) => setTimeout(r, waitMs));
  }
  if (!acquired) {
    throw new Error("ROOM_BUSY");
  }
  try {
    return await fn();
  } finally {
    try {
      const current = await store.get(key);
      if (current === token) {
        await store.del(key);
      }
    } catch {
    }
  }
}
async function recordMatchAndStatsIfNeeded(room) {
  if (room.phase !== "gameover" || room.statsRecorded) return;
  const hasActivity = room.board.some((c) => c.used) || room.members.some((m) => m.isPlaying && (m.score !== 0 || m.lives < m.maxLives)) || room.teams.red.score !== 0 || room.teams.blue.score !== 0 || room.teams.red.lives < room.teams.red.maxLives || room.teams.blue.lives < room.teams.blue.maxLives;
  if (!hasActivity) {
    room.statsRecorded = true;
    return;
  }
  const store = getStore();
  const matchId = room.matchId || `match_${room.code}_${room.roundNumber}`;
  const onceKey = `qd:match_once:${matchId}`;
  const acquired = await store.set(onceKey, "1", { nx: true, ex: 60 * 60 * 24 });
  room.statsRecorded = true;
  if (acquired !== "OK") return;
  const rankings = buildRankings(room);
  const winner = rankings[0] ?? null;
  const playingMembers = getPlayingMembers(room);
  const topScore = winner ? winner.score : null;
  const winningActorIds = new Set(
    topScore !== null ? rankings.filter((r) => r.score === topScore).map((r) => r.actorId) : []
  );
  const matchRecord = {
    id: generateId("m"),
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
      ...r.team ? { team: r.team } : {}
    })),
    playedAt: (/* @__PURE__ */ new Date()).toISOString()
  };
  const statTasks = playingMembers.map((m) => {
    const actorId = getActorIdForMember(room, m);
    const won = actorId ? winningActorIds.has(actorId) : false;
    const score = room.settings.mode === "team" && m.team ? room.teams[m.team]?.score ?? 0 : m.score;
    return db.incrementUserStats(m.userId, {
      gamesPlayed: 1,
      gamesWon: won ? 1 : 0,
      totalPoints: Math.max(0, score),
      highScoreCandidate: score
    });
  });
  await Promise.all([db.recordMatch(matchRecord), ...statTasks]);
}
function getTargetUserIdsForActor(room, actorId, preferredUserId) {
  if (preferredUserId) return [preferredUserId];
  if (room.settings.mode === "team") {
    return room.members.filter((m) => m.isPlaying && m.team === actorId).map((m) => m.userId);
  }
  return [actorId];
}
function parseRoom(raw) {
  if (!raw) return null;
  if (typeof raw === "string") {
    try {
      return JSON.parse(raw);
    } catch {
      return null;
    }
  }
  return raw;
}
function createTeamState(id, name, lives) {
  return {
    id,
    name,
    score: 0,
    lives,
    maxLives: lives,
    challengeAvailable: true
  };
}
function emitBanner(room, text, tone) {
  room.lastEventBanner = { text, tone, id: generateId("bn") };
}
function getPlayingMembers(room) {
  return room.members.filter((m) => m.isPlaying);
}
function getActorIdForMember(room, member) {
  if (!member.isPlaying) return null;
  if (room.settings.mode === "team") return member.team;
  return member.userId;
}
function getActorLabel(room, actorId) {
  if (room.settings.mode === "team") {
    return actorId === "red" ? room.teams.red.name : room.teams.blue.name;
  }
  return room.members.find((m) => m.userId === actorId)?.name ?? "Spieler";
}
function getActorAvatarNames(room, actorId) {
  if (room.settings.mode === "team") {
    return room.members.filter((m2) => m2.isPlaying && m2.team === actorId).map((m2) => m2.name);
  }
  const m = room.members.find((item) => item.userId === actorId);
  return m ? [m.name] : [];
}
function getActorAvatarUrls(room, actorId) {
  if (room.settings.mode === "team") {
    return room.members.filter((m2) => m2.isPlaying && m2.team === actorId).map((m2) => m2.avatarUrl ?? null);
  }
  const m = room.members.find((item) => item.userId === actorId);
  return m ? [m.avatarUrl ?? null] : [];
}
function getActorLives(room, actorId) {
  if (room.settings.mode === "team") {
    return actorId === "red" ? room.teams.red.lives : room.teams.blue.lives;
  }
  return room.members.find((m) => m.userId === actorId)?.lives ?? 0;
}
function isActorChallengeAvailable(room, actorId) {
  if (room.settings.mode === "team") {
    return actorId === "red" ? room.teams.red.challengeAvailable : room.teams.blue.challengeAvailable;
  }
  return room.members.find((m) => m.userId === actorId)?.challengeAvailable ?? false;
}
function setActorChallengeAvailable(room, actorId, val) {
  if (room.settings.mode === "team") {
    if (actorId === "red") room.teams.red.challengeAvailable = val;
    else room.teams.blue.challengeAvailable = val;
    return;
  }
  const m = room.members.find((item) => item.userId === actorId);
  if (m) m.challengeAvailable = val;
}
function adjustActorScoreAndLives(room, actorId, scoreDelta, livesDelta) {
  if (room.settings.mode === "team") {
    const team = actorId === "red" ? room.teams.red : room.teams.blue;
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
function getAliveActorIds(room) {
  return room.turnOrder.filter((id) => getActorLives(room, id) > 0);
}
function getEligibleStealActorIds(room, attempted) {
  return getAliveActorIds(room).filter((id) => !attempted.includes(id));
}
function autoBalanceTeams(room) {
  const playing = getPlayingMembers(room);
  let redCount = 0;
  let blueCount = 0;
  playing.forEach((m) => {
    if (m.team === "red" && redCount < MAX_TEAM_SIZE) redCount++;
    else if (m.team === "blue" && blueCount < MAX_TEAM_SIZE) blueCount++;
    else m.team = null;
  });
  playing.forEach((m) => {
    if (!m.team) {
      if (redCount <= blueCount && redCount < MAX_TEAM_SIZE) {
        m.team = "red";
        redCount++;
      } else {
        m.team = "blue";
        blueCount++;
      }
    }
  });
  room.members.forEach((m) => {
    if (!m.isPlaying) m.team = null;
  });
}
function nextColorIndex(room) {
  const used = new Set(room.members.map((m) => m.colorIndex));
  for (let i = 0; i < MAX_MEMBERS; i++) {
    if (!used.has(i)) return i;
  }
  return room.members.length % MAX_MEMBERS;
}
function buildRankings(room) {
  if (room.settings.mode === "team") {
    return ["red", "blue"].map((id) => {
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
        memberRoles: teamMembers.map((m) => m.role ?? "user"),
        team: id
      };
    }).sort((a, b) => b.score - a.score || b.lives - a.lives);
  }
  return getPlayingMembers(room).map((m) => ({
    actorId: m.userId,
    label: m.name,
    score: m.score,
    lives: m.lives,
    maxLives: m.maxLives,
    memberNames: [m.name],
    memberAvatarUrls: [m.avatarUrl ?? null],
    memberRoles: [m.role ?? "user"],
    colorIndex: m.colorIndex
  })).sort((a, b) => b.score - a.score || b.lives - a.lives);
}
function getNormalizedTeamCategories(room, allCats) {
  const validIds = new Set(allCats.map((c) => c.id));
  const raw = room.settings.teamCategoryIds;
  const redSeen = /* @__PURE__ */ new Set();
  const red = [];
  for (const id of raw?.red ?? []) {
    if (typeof id === "string" && validIds.has(id) && !redSeen.has(id) && red.length < 3) {
      redSeen.add(id);
      red.push(id);
    }
  }
  const blueSeen = /* @__PURE__ */ new Set();
  const blue = [];
  for (const id of raw?.blue ?? []) {
    if (typeof id === "string" && validIds.has(id) && !redSeen.has(id) && !blueSeen.has(id) && blue.length < 3) {
      blueSeen.add(id);
      blue.push(id);
    }
  }
  return { red, blue };
}
function getStartReadiness(room, allCats) {
  const playing = getPlayingMembers(room);
  if (playing.length < 2) {
    return { allReady: false, reason: "Mindestens 2 aktive Spieler werden ben\xF6tigt." };
  }
  if (room.settings.mode === "team") {
    const redCount = playing.filter((m) => m.team === "red").length;
    const blueCount = playing.filter((m) => m.team === "blue").length;
    if (redCount < 1 || blueCount < 1) {
      return { allReady: false, reason: "Jedes Team braucht mindestens 1 Spieler." };
    }
    if (redCount > MAX_TEAM_SIZE || blueCount > MAX_TEAM_SIZE) {
      return { allReady: false, reason: "Maximal 4 Spieler pro Team erlaubt." };
    }
  }
  const notReady = playing.filter((m) => m.userId !== room.hostUserId && !m.ready);
  if (notReady.length > 0) {
    return {
      allReady: false,
      reason: `Warte auf Bereit: ${notReady.map((m) => m.name).join(", ")}`
    };
  }
  if (room.settings.mode === "team") {
    const teamCats = getNormalizedTeamCategories(room, allCats);
    if (teamCats.red.length < 3 && teamCats.blue.length < 3) {
      return {
        allReady: false,
        reason: `${room.teams.red.name} (${teamCats.red.length}/3) und ${room.teams.blue.name} (${teamCats.blue.length}/3) m\xFCssen je 3 Kategorien w\xE4hlen.`
      };
    }
    if (teamCats.red.length < 3) {
      return {
        allReady: false,
        reason: `${room.teams.red.name} muss noch ${3 - teamCats.red.length} Kategorie${3 - teamCats.red.length === 1 ? "" : "n"} w\xE4hlen (${teamCats.red.length}/3).`
      };
    }
    if (teamCats.blue.length < 3) {
      return {
        allReady: false,
        reason: `${room.teams.blue.name} muss noch ${3 - teamCats.blue.length} Kategorie${3 - teamCats.blue.length === 1 ? "" : "n"} w\xE4hlen (${teamCats.blue.length}/3).`
      };
    }
  } else {
    const chosenCats = room.settings.selectedCategoryIds.filter(
      (id) => allCats.some((c) => c.id === id)
    );
    if (chosenCats.length < 1) {
      return { allReady: false, reason: "Mindestens eine Kategorie muss gew\xE4hlt sein." };
    }
  }
  return { allReady: true, reason: null };
}
function markCellSolved(room, cellKey, actorId, outcome) {
  const cell = room.board.find((c) => c.key === cellKey);
  if (!cell) return;
  cell.used = true;
  cell.outcome = outcome;
  cell.solvedByActorId = actorId;
  cell.solvedByLabel = actorId ? getActorLabel(room, actorId) : null;
}
function revealUnansweredAndClose(room, aq, nowMs) {
  markCellSolved(room, aq.cellKey, null, "unanswered");
  aq.stage = "resolved";
  aq.lastVerdict = "unanswered";
  aq.revealedAnswer = aq.sourceQuestion.answer;
  aq.deadlineMs = nowMs + RESOLVED_DISPLAY_MS;
  aq.statusMessage = `Niemand wusste es. Richtige Antwort: ${aq.sourceQuestion.answer}`;
}
function advanceAfterWrong(room, aq, nowMs) {
  const eligible = getEligibleStealActorIds(room, aq.attemptedActorIds);
  if (eligible.length > 0) {
    aq.stage = "buzz_open";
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
function processWrongOutcome(room, aq, submitted, byName, wasTimeout, nowMs, wasGiveUp = false) {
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
  aq.lastVerdict = wasGiveUp ? "give_up" : wasTimeout ? "timeout" : "wrong";
  aq.lastWrongActorId = wrongActorId;
  if (!wasTimeout && !wasGiveUp && submitted.length > 0) {
    const existing = Array.isArray(aq.wrongAnswers) ? aq.wrongAnswers : [];
    const lower = submitted.toLowerCase();
    if (!existing.some((item) => item.toLowerCase() === lower)) {
      aq.wrongAnswers = [...existing, submitted];
    }
  }
  const isMultipleChoice = Array.isArray(aq.sourceQuestion.options) && aq.sourceQuestion.options.length >= 2;
  const canChallenge = !wasTimeout && !wasGiveUp && !isMultipleChoice && submitted.length > 0 && isActorChallengeAvailable(room, wrongActorId);
  aq.canChallengeLastWrong = canChallenge;
  if (wasGiveUp) {
    aq.statusMessage = `Keine Ahnung! -${penalty} Punkte & -1 Leben f\xFCr ${aq.actorLabel}.`;
    emitBanner(room, `${aq.actorLabel} passt (-${penalty} Pkt) \u2013 Buzzer offen!`, "error");
  } else if (wasTimeout) {
    aq.statusMessage = `Zeit abgelaufen! -${penalty} Punkte & -1 Leben f\xFCr ${aq.actorLabel}.`;
    emitBanner(room, `${aq.actorLabel}: Zeit abgelaufen (-${penalty} Pkt) \u2013 Buzzer offen!`, "error");
  } else {
    aq.statusMessage = `Falsch! -${penalty} Punkte & -1 Leben f\xFCr ${aq.actorLabel}.`;
    emitBanner(room, `${aq.actorLabel} liegt falsch (-${penalty} Pkt) \u2013 Buzzer offen!`, "error");
  }
  advanceAfterWrong(room, aq, nowMs);
}
function finishActiveQuestion(room) {
  const aq = room.activeQuestion;
  const prevOriginal = aq?.originalActorId ?? null;
  room.activeQuestion = null;
  const remainingCells = room.board.some((c) => !c.used);
  const aliveActors = getAliveActorIds(room);
  if (!remainingCells || aliveActors.length <= 1) {
    room.phase = "gameover";
    const winner = buildRankings(room)[0];
    emitBanner(
      room,
      winner ? `Spiel vorbei! ${winner.label} gewinnt!` : "Spiel vorbei!",
      "success"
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
function advanceRoomTimers(room, nowMs) {
  let changed = false;
  for (let i = 0; i < 4; i++) {
    const aq = room.activeQuestion;
    if (!aq || aq.deadlineMs === null || nowMs < aq.deadlineMs) break;
    if (aq.stage === "answering") {
      processWrongOutcome(room, aq, "", "Zeit abgelaufen", true, nowMs);
      changed = true;
    } else if (aq.stage === "wrong_review" || aq.stage === "challenge_result") {
      advanceAfterWrong(room, aq, nowMs);
      changed = true;
    } else if (aq.stage === "buzz_open") {
      revealUnansweredAndClose(room, aq, nowMs);
      changed = true;
    } else if (aq.stage === "resolved") {
      finishActiveQuestion(room);
      changed = true;
    } else {
      break;
    }
  }
  return changed;
}
function buildSnapshotForUser(room, viewerUserId, allCats, nowMs) {
  const host = room.members.find((m) => m.userId === room.hostUserId);
  const turnActorId = room.phase === "playing" && room.turnOrder.length > 0 ? room.turnOrder[room.turnIndex % room.turnOrder.length] : null;
  const { allReady, reason } = getStartReadiness(room, allCats);
  let activeQuestion = null;
  if (room.activeQuestion) {
    const aq = room.activeQuestion;
    const includeReviewAnswers = aq.stage === "challenge" && (viewerUserId === aq.challengeReviewerUserId || viewerUserId === room.hostUserId);
    activeQuestion = {
      cellKey: aq.cellKey,
      categoryId: aq.categoryId,
      categoryName: aq.categoryName,
      points: aq.points,
      prompt: aq.prompt,
      ...aq.options && aq.options.length >= 2 ? { options: aq.options } : {},
      ...aq.wrongAnswers && aq.wrongAnswers.length > 0 ? { wrongAnswers: [...aq.wrongAnswers] } : {},
      ...aq.flagCode ? { flagCode: aq.flagCode } : {},
      ...aq.imageUrl ? { imageUrl: aq.imageUrl } : {},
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
      acceptedAnswersForReview: includeReviewAnswers ? aq.sourceQuestion.acceptedAnswers : void 0,
      statusMessage: aq.statusMessage
    };
  }
  return {
    code: room.code,
    version: room.version ?? 1,
    phase: room.phase,
    hostUserId: room.hostUserId,
    hostName: host?.name ?? "Host",
    hostRole: host?.role ?? "user",
    hostAvatarUrl: host?.avatarUrl ?? null,
    settings: {
      ...room.settings,
      isPublic: room.settings.isPublic !== false,
      selectedCategoryIds: [...room.settings.selectedCategoryIds],
      teamCategoryIds: getNormalizedTeamCategories(room, allCats)
    },
    members: room.members.map(({ lastSeenMs, ...m }) => ({
      ...m,
      role: m.role ?? "user",
      avatarUrl: m.avatarUrl ?? null,
      connected: nowMs - lastSeenMs < 2e4
    })),
    bannedUsers: [...room.bannedUsers ?? []],
    teams: {
      red: { ...room.teams.red },
      blue: { ...room.teams.blue }
    },
    categories: room.boardCategories.length > 0 ? room.boardCategories : allCats.filter((c) => room.settings.selectedCategoryIds.includes(c.id)).slice(0, 6).map((c) => ({ id: c.id, name: c.name })),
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
    lastEventBanner: room.lastEventBanner
  };
}
async function loadRoom(code) {
  const store = getStore();
  const raw = await store.get(roomKey(code));
  return parseRoom(raw);
}
async function saveRoom(room) {
  const store = getStore();
  room.version = (room.version ?? 0) + 1;
  await store.set(roomKey(room.code), room, { ex: ROOM_TTL_SECONDS });
}
var gameManager = {
  async getUserActiveRoomCode(userId) {
    const store = getStore();
    const code = await store.get(userRoomKey(userId));
    if (!code) return null;
    const room = await loadRoom(code);
    if (!room || !room.members.some((m) => m.userId === userId)) {
      await store.del(userRoomKey(userId));
      return null;
    }
    return code;
  },
  async roomExists(code) {
    const room = await loadRoom(code);
    return room !== null;
  },
  async createRoomForUser(user) {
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
    const room = {
      code,
      version: 1,
      createdAtMs: nowMs,
      phase: "lobby",
      hostUserId: user.id,
      settings: {
        mode: "ffa",
        answerTimeSec: 25,
        livesPerActor: 3,
        selectedCategoryIds: defaultCatIds,
        teamCategoryIds: { red: [], blue: [] },
        hostPlays: false,
        isPublic: true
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
          challengeAvailable: true
        }
      ],
      bannedUsers: [],
      teams: {
        red: createTeamState("red", "Team Rot", 3),
        blue: createTeamState("blue", "Team Blau", 3)
      },
      boardCategories: [],
      boardQuestions: {},
      board: [],
      turnOrder: [],
      turnIndex: 0,
      activeQuestion: null,
      roundNumber: 1,
      lastEventBanner: null
    };
    await Promise.all([
      store.set(roomKey(code), room, { ex: ROOM_TTL_SECONDS }),
      store.set(userRoomKey(user.id), code, { ex: ROOM_TTL_SECONDS }),
      store.hset(ROOMS_INDEX_KEY, { [code]: nowMs })
    ]);
    return code;
  },
  async listPublicRooms() {
    const store = getStore();
    const indexRaw = await store.hgetall(ROOMS_INDEX_KEY);
    if (!indexRaw) return [];
    const codes = Object.keys(indexRaw).filter((c) => /^\d{6}$/.test(c));
    if (codes.length === 0) return [];
    const nowMs = Date.now();
    const loaded = await Promise.all(
      codes.map(async (code) => ({
        code,
        indexedAt: Number(indexRaw[code]) || 0,
        room: await loadRoom(code)
      }))
    );
    const staleIndexCodes = [];
    const expiredRoomDeletes = [];
    const summaries = [];
    for (const item of loaded) {
      if (!item.room || item.room.members.length === 0) {
        staleIndexCodes.push(item.code);
        continue;
      }
      const r = item.room;
      const latestMemberSeen = r.members.reduce((max, m) => Math.max(max, m.lastSeenMs || 0), 0);
      const lastActivityMs = latestMemberSeen > 0 ? latestMemberSeen : r.createdAtMs ?? item.indexedAt;
      if (nowMs - lastActivityMs > STALE_ROOM_CLEANUP_MS) {
        staleIndexCodes.push(item.code);
        expiredRoomDeletes.push(store.del(roomKey(item.code)));
        for (const m of r.members) {
          expiredRoomDeletes.push(
            store.get(userRoomKey(m.userId)).then((cur) => {
              if (cur === item.code) return store.del(userRoomKey(m.userId));
              return 0;
            })
          );
        }
        continue;
      }
      if (r.settings.isPublic === false) continue;
      if (r.phase === "gameover") continue;
      if (nowMs - lastActivityMs > PUBLIC_ROOM_INACTIVE_MS) continue;
      const host = r.members.find((m) => m.userId === r.hostUserId) ?? r.members[0];
      summaries.push({
        code: r.code,
        hostName: host?.name ?? "Host",
        hostRole: host?.role ?? "user",
        hostAvatarUrl: host?.avatarUrl ?? null,
        mode: r.settings.mode,
        phase: r.phase,
        memberCount: r.members.length,
        maxMembers: MAX_MEMBERS,
        isPublic: true,
        canJoin: r.phase === "lobby" && r.members.length < MAX_MEMBERS,
        createdAtMs: r.createdAtMs ?? item.indexedAt
      });
    }
    if (staleIndexCodes.length > 0 || expiredRoomDeletes.length > 0) {
      try {
        await Promise.all([
          ...staleIndexCodes.length > 0 ? [store.hdel(ROOMS_INDEX_KEY, ...staleIndexCodes)] : [],
          ...expiredRoomDeletes
        ]);
      } catch {
      }
    }
    return summaries.sort((a, b) => {
      if (a.phase === "lobby" && b.phase !== "lobby") return -1;
      if (a.phase !== "lobby" && b.phase === "lobby") return 1;
      if (a.canJoin && !b.canJoin) return -1;
      if (!a.canJoin && b.canJoin) return 1;
      return b.createdAtMs - a.createdAtMs;
    }).slice(0, 40);
  },
  async listAllRoomsForAdmin() {
    const store = getStore();
    const indexRaw = await store.hgetall(ROOMS_INDEX_KEY);
    if (!indexRaw) return [];
    const codes = Object.keys(indexRaw).filter((c) => /^\d{6}$/.test(c));
    if (codes.length === 0) return [];
    const nowMs = Date.now();
    const loaded = await Promise.all(
      codes.map(async (code) => ({
        code,
        indexedAt: Number(indexRaw[code]) || 0,
        room: await loadRoom(code)
      }))
    );
    const staleCodes = [];
    const summaries = [];
    for (const item of loaded) {
      if (!item.room || item.room.members.length === 0) {
        staleCodes.push(item.code);
        continue;
      }
      const r = item.room;
      const latestMemberSeen = r.members.reduce((max, m) => Math.max(max, m.lastSeenMs || 0), 0);
      const lastActivityMs = latestMemberSeen > 0 ? latestMemberSeen : r.createdAtMs ?? item.indexedAt;
      const connectedCount = r.members.filter((m) => nowMs - m.lastSeenMs < CONNECTED_WINDOW_MS).length;
      const host = r.members.find((m) => m.userId === r.hostUserId) ?? r.members[0];
      summaries.push({
        code: r.code,
        hostName: host?.name ?? "Host",
        hostRole: host?.role ?? "user",
        hostAvatarUrl: host?.avatarUrl ?? null,
        mode: r.settings.mode,
        phase: r.phase,
        memberCount: r.members.length,
        maxMembers: MAX_MEMBERS,
        isPublic: r.settings.isPublic !== false,
        canJoin: r.phase === "lobby" && r.members.length < MAX_MEMBERS,
        createdAtMs: r.createdAtMs ?? item.indexedAt,
        lastActivityMs,
        connectedCount
      });
    }
    if (staleCodes.length > 0) {
      try {
        await store.hdel(ROOMS_INDEX_KEY, ...staleCodes);
      } catch {
      }
    }
    return summaries.sort((a, b) => b.lastActivityMs - a.lastActivityMs).slice(0, 80);
  },
  async deleteRoom(code) {
    const store = getStore();
    const doDelete = async () => {
      const room = await loadRoom(code);
      await Promise.all([
        store.del(roomKey(code)),
        store.hdel(ROOMS_INDEX_KEY, code)
      ]);
      if (!room) {
        return { deleted: false, code };
      }
      await Promise.all(
        room.members.map(async (m) => {
          const cur = await store.get(userRoomKey(m.userId));
          if (cur === code) {
            await store.del(userRoomKey(m.userId));
          }
        })
      );
      const host = room.members.find((m) => m.userId === room.hostUserId) ?? room.members[0];
      return {
        deleted: true,
        code,
        hostName: host?.name ?? "Host",
        memberCount: room.members.length,
        phase: room.phase
      };
    };
    try {
      return await withRoomLock(code, doDelete);
    } catch (err) {
      if (err instanceof Error && err.message === "ROOM_BUSY") {
        return await doDelete();
      }
      throw err;
    }
  },
  async getRoomSnapshot(code, user, sinceVersion) {
    const room = await loadRoom(code);
    if (!room) return { error: `Raum \u201E${code}\u201C existiert nicht.`, status: 404 };
    const member = room.members.find((m) => m.userId === user.id);
    if (!member) {
      if ((room.bannedUsers ?? []).some((b) => b.userId === user.id)) {
        return { error: "Du wurdest aus diesem Raum gesperrt.", status: 403 };
      }
      return { error: "Du bist kein Mitglied dieses Raums oder wurdest entfernt.", status: 403 };
    }
    const nowMs = Date.now();
    let dirty = advanceRoomTimers(room, nowMs);
    if (nowMs - member.lastSeenMs > PRESENCE_STALE_MS) {
      member.lastSeenMs = nowMs;
      member.connected = true;
      dirty = true;
    }
    if (dirty) {
      if (room.phase === "gameover" && !room.statsRecorded) {
        await recordMatchAndStatsIfNeeded(room);
      }
      await saveRoom(room);
    } else if (typeof sinceVersion === "number" && Number.isFinite(sinceVersion) && (room.version ?? 1) === sinceVersion) {
      return {
        unchanged: true,
        version: room.version ?? 1,
        serverTimeMs: nowMs
      };
    }
    const allCats = await db.listCategories();
    return { room: buildSnapshotForUser(room, user.id, allCats, nowMs) };
  },
  async joinRoom(code, user) {
    try {
      return await withRoomLock(code, async () => {
        const store = getStore();
        const room = await loadRoom(code);
        if (!room) return { error: `Raum \u201E${code}\u201C existiert nicht.`, status: 404 };
        if ((room.bannedUsers ?? []).some((b) => b.userId === user.id)) {
          return { error: "Du wurdest vom Host aus diesem Raum gesperrt.", status: 403 };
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
          const allCats2 = await db.listCategories();
          return { room: buildSnapshotForUser(room, user.id, allCats2, nowMs) };
        }
        if (room.phase !== "lobby") {
          return { error: "Dieses Spiel l\xE4uft bereits.", status: 409 };
        }
        if (room.members.length >= MAX_MEMBERS) {
          return { error: "Dieser Raum ist bereits voll (maximal 8 Personen).", status: 409 };
        }
        const newMember = {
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
          challengeAvailable: true
        };
        room.members.push(newMember);
        if (room.settings.mode === "team") {
          autoBalanceTeams(room);
        }
        emitBanner(room, `${user.name} ist beigetreten.`, "info");
        await saveRoom(room);
        await store.set(userRoomKey(user.id), code, { ex: ROOM_TTL_SECONDS });
        const allCats = await db.listCategories();
        return { room: buildSnapshotForUser(room, user.id, allCats, nowMs) };
      });
    } catch (err) {
      if (err instanceof Error && err.message === "ROOM_BUSY") {
        return { error: "Der Raum verarbeitet gerade eine andere Aktion. Bitte kurz erneut versuchen.", status: 409 };
      }
      throw err;
    }
  },
  async leaveRoom(code, user) {
    const store = getStore();
    await store.del(userRoomKey(user.id));
    try {
      await withRoomLock(code, async () => {
        const room = await loadRoom(code);
        if (!room) return;
        const idx = room.members.findIndex((m) => m.userId === user.id);
        if (idx === -1) return;
        const leaving = room.members[idx];
        if (room.phase === "lobby") {
          room.members.splice(idx, 1);
          if (room.members.length === 0) {
            await Promise.all([
              store.del(roomKey(code)),
              store.hdel(ROOMS_INDEX_KEY, code)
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
          if (room.members.length < 3 && room.settings.mode === "team") {
            room.settings.mode = "ffa";
            room.settings.teamCategoryIds = { red: [], blue: [] };
            room.members.forEach((m) => {
              m.team = null;
            });
          }
          emitBanner(room, `${leaving.name} hat den Raum verlassen.`, "info");
          await saveRoom(room);
        } else {
          leaving.connected = false;
          leaving.lastSeenMs = 0;
          await saveRoom(room);
        }
      });
    } catch {
    }
    return { ok: true };
  },
  async performAction(code, user, msg) {
    const type = typeof msg.type === "string" ? msg.type : "";
    if (type === "room:leave") {
      await this.leaveRoom(code, user);
      return { left: true };
    }
    try {
      return await withRoomLock(code, async () => {
        const room = await loadRoom(code);
        if (!room) return { error: "Raum wurde nicht gefunden.", status: 404 };
        const member = room.members.find((m) => m.userId === user.id);
        if (!member) return { error: "Du bist kein Mitglied dieses Raums.", status: 403 };
        const nowMs = Date.now();
        advanceRoomTimers(room, nowMs);
        member.lastSeenMs = nowMs;
        member.connected = true;
        const allCats = await db.listCategories();
        switch (type) {
          case "lobby:set_ready": {
            if (room.phase !== "lobby" || !member.isPlaying || member.isHost) break;
            member.ready = Boolean(msg.ready);
            break;
          }
          case "lobby:set_team_name": {
            if (room.phase !== "lobby" || room.settings.mode !== "team") break;
            const teamId = msg.team === "red" || msg.team === "blue" ? msg.team : null;
            if (!teamId) break;
            const isHost = room.hostUserId === user.id;
            if (!isHost && member.team !== teamId) {
              return { error: "Nur der Host oder Teammitglieder d\xFCrfen den Teamnamen \xE4ndern.", status: 403 };
            }
            const rawName = typeof msg.name === "string" ? msg.name.trim().slice(0, 24) : "";
            if (rawName.length < 2) {
              return { error: "Teamname muss mindestens 2 Zeichen lang sein.", status: 400 };
            }
            room.teams[teamId].name = rawName;
            break;
          }
          case "lobby:kick_member": {
            if (room.phase !== "lobby") break;
            if (room.hostUserId !== user.id) {
              return { error: "Nur der Host darf Spieler entfernen.", status: 403 };
            }
            const targetId = typeof msg.targetUserId === "string" ? msg.targetUserId : typeof msg.userId === "string" ? msg.userId : "";
            if (!targetId || targetId === user.id) {
              return { error: "Du kannst dich nicht selbst entfernen.", status: 400 };
            }
            const targetIdx = room.members.findIndex((m) => m.userId === targetId);
            if (targetIdx === -1) {
              return { error: "Spieler ist nicht im Raum.", status: 404 };
            }
            const [removed] = room.members.splice(targetIdx, 1);
            await getStore().del(userRoomKey(removed.userId));
            if (room.members.length < 3 && room.settings.mode === "team") {
              room.settings.mode = "ffa";
              room.settings.teamCategoryIds = { red: [], blue: [] };
              room.members.forEach((m) => {
                m.team = null;
              });
            }
            emitBanner(room, `${removed.name} wurde aus dem Raum entfernt.`, "info");
            break;
          }
          case "lobby:ban_member": {
            if (room.phase !== "lobby") break;
            if (room.hostUserId !== user.id) {
              return { error: "Nur der Host darf Spieler aus dem Raum sperren.", status: 403 };
            }
            const targetId = typeof msg.targetUserId === "string" ? msg.targetUserId : typeof msg.userId === "string" ? msg.userId : "";
            if (!targetId || targetId === user.id) {
              return { error: "Du kannst dich nicht selbst sperren.", status: 400 };
            }
            const targetIdx = room.members.findIndex((m) => m.userId === targetId);
            if (targetIdx === -1) {
              return { error: "Spieler ist nicht im Raum.", status: 404 };
            }
            const [removed] = room.members.splice(targetIdx, 1);
            room.bannedUsers = room.bannedUsers ?? [];
            if (!room.bannedUsers.some((b) => b.userId === removed.userId)) {
              room.bannedUsers.push({
                userId: removed.userId,
                name: removed.name,
                username: removed.username,
                bannedAt: (/* @__PURE__ */ new Date()).toISOString()
              });
            }
            await getStore().del(userRoomKey(removed.userId));
            if (room.members.length < 3 && room.settings.mode === "team") {
              room.settings.mode = "ffa";
              room.settings.teamCategoryIds = { red: [], blue: [] };
              room.members.forEach((m) => {
                m.team = null;
              });
            }
            emitBanner(room, `${removed.name} wurde aus dem Raum gesperrt.`, "error");
            break;
          }
          case "lobby:unban_member": {
            if (room.hostUserId !== user.id) {
              return { error: "Nur der Host darf Sperren aufheben.", status: 403 };
            }
            const targetId = typeof msg.targetUserId === "string" ? msg.targetUserId : typeof msg.userId === "string" ? msg.userId : "";
            room.bannedUsers = (room.bannedUsers ?? []).filter((b) => b.userId !== targetId);
            emitBanner(room, "Raumsperre wurde aufgehoben.", "info");
            break;
          }
          case "lobby:set_team": {
            if (room.phase !== "lobby" || room.settings.mode !== "team" || !member.isPlaying) break;
            const team = msg.team === "red" || msg.team === "blue" ? msg.team : null;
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
          case "lobby:toggle_team_category": {
            if (room.phase !== "lobby" || room.settings.mode !== "team") break;
            const categoryId = typeof msg.categoryId === "string" ? msg.categoryId : "";
            if (!allCats.some((c) => c.id === categoryId)) {
              return { error: "Kategorie wurde nicht gefunden.", status: 404 };
            }
            const isHost = room.hostUserId === user.id;
            let targetTeam = null;
            if (msg.team === "red" || msg.team === "blue") {
              if (!isHost && member.team !== msg.team) {
                return { error: "Du kannst nur Kategorien f\xFCr dein eigenes Team w\xE4hlen.", status: 403 };
              }
              targetTeam = msg.team;
            } else if (member.team === "red" || member.team === "blue") {
              targetTeam = member.team;
            }
            if (!targetTeam) {
              return { error: "Bitte w\xE4hle zuerst ein Team aus.", status: 400 };
            }
            const teamCats = getNormalizedTeamCategories(room, allCats);
            const otherTeam = targetTeam === "red" ? "blue" : "red";
            if (teamCats[otherTeam].includes(categoryId)) {
              const otherName = otherTeam === "red" ? room.teams.red.name : room.teams.blue.name;
              return {
                error: `Diese Kategorie wurde bereits von ${otherName} gew\xE4hlt.`,
                status: 409
              };
            }
            if (teamCats[targetTeam].includes(categoryId)) {
              teamCats[targetTeam] = teamCats[targetTeam].filter((id) => id !== categoryId);
            } else {
              if (teamCats[targetTeam].length >= 3) {
                return { error: "Jedes Team kann genau 3 Kategorien w\xE4hlen.", status: 400 };
              }
              teamCats[targetTeam] = [...teamCats[targetTeam], categoryId];
            }
            room.settings.teamCategoryIds = teamCats;
            room.settings.selectedCategoryIds = [...teamCats.red, ...teamCats.blue];
            break;
          }
          case "lobby:update_settings": {
            if (room.phase !== "lobby") break;
            if (room.hostUserId !== user.id) {
              return { error: "Nur der Host darf Einstellungen \xE4ndern.", status: 403 };
            }
            if (typeof msg.hostPlays === "boolean") {
              room.settings.hostPlays = msg.hostPlays;
              const host = room.members.find((m) => m.userId === room.hostUserId);
              if (host) {
                host.isPlaying = msg.hostPlays;
                host.ready = false;
                if (!msg.hostPlays) host.team = null;
              }
              if (room.settings.mode === "team") autoBalanceTeams(room);
            }
            if (msg.mode === "ffa" || msg.mode === "team") {
              if (msg.mode === "team" && room.members.length < 3) {
                return { error: "Team-Modus ist erst ab 3 Personen in der Lobby verf\xFCgbar.", status: 400 };
              }
              const modeChanged = room.settings.mode !== msg.mode;
              room.settings.mode = msg.mode;
              if (msg.mode === "team") {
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
            if (typeof msg.answerTimeSec === "number" && Number.isFinite(msg.answerTimeSec)) {
              room.settings.answerTimeSec = Math.max(10, Math.min(90, Math.round(msg.answerTimeSec)));
            }
            if (typeof msg.isPublic === "boolean") {
              room.settings.isPublic = msg.isPublic;
            }
            if (typeof msg.livesPerActor === "number" && Number.isFinite(msg.livesPerActor)) {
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
              const clean = msg.selectedCategoryIds.filter((id) => typeof id === "string" && validIds.has(id)).slice(0, 6);
              if (clean.length > 0) {
                room.settings.selectedCategoryIds = Array.from(new Set(clean));
              }
            }
            break;
          }
          case "lobby:start": {
            if (room.phase !== "lobby") break;
            if (room.hostUserId !== user.id) {
              return { error: "Nur der Host darf das Spiel starten.", status: 403 };
            }
            const { allReady, reason } = getStartReadiness(room, allCats);
            if (!allReady) {
              return { error: reason ?? "Noch nicht alle bereit.", status: 400 };
            }
            let chosenEntries;
            if (room.settings.mode === "team") {
              const teamCats = getNormalizedTeamCategories(room, allCats);
              chosenEntries = [
                ...teamCats.red.map((id) => allCats.find((c) => c.id === id)).filter((c) => Boolean(c)).map((cat) => ({ cat, pickedByTeam: "red" })),
                ...teamCats.blue.map((id) => allCats.find((c) => c.id === id)).filter((c) => Boolean(c)).map((cat) => ({ cat, pickedByTeam: "blue" }))
              ];
              if (chosenEntries.length !== 6) {
                return { error: "Beide Teams m\xFCssen jeweils genau 3 Kategorien w\xE4hlen.", status: 400 };
              }
            } else {
              chosenEntries = room.settings.selectedCategoryIds.map((id) => allCats.find((c) => c.id === id)).filter((c) => Boolean(c)).slice(0, 6).map((cat) => ({ cat }));
            }
            if (chosenEntries.length === 0) {
              return { error: "Keine Kategorien verf\xFCgbar.", status: 400 };
            }
            const [allQuestions, usageMap] = await Promise.all([
              db.listQuestions(),
              db.getQuestionUsageMap()
            ]);
            room.boardCategories = chosenEntries.map(({ cat, pickedByTeam }) => ({
              id: cat.id,
              name: cat.name,
              ...pickedByTeam ? { pickedByTeam } : {}
            }));
            room.boardQuestions = {};
            room.board = [];
            const usedSet = new Set(room.usedQuestionIds ?? []);
            const lastRoundSet = new Set(room.lastRoundQuestionIds ?? []);
            const pickedGlobalIds = [];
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
                    outcome: null
                  });
                } else {
                  const unusedPool = pool.filter((q) => !usedSet.has(q.id));
                  let sourcePool = unusedPool;
                  if (unusedPool.length === 0) {
                    pool.forEach((q) => usedSet.delete(q.id));
                    const notLastRound = pool.filter((q) => !lastRoundSet.has(q.id));
                    sourcePool = notLastRound.length > 0 ? notLastRound : pool;
                  }
                  let minUsage = Infinity;
                  for (const q of sourcePool) {
                    const ts = usageMap[q.id] ?? 0;
                    if (ts < minUsage) minUsage = ts;
                  }
                  const lruCandidates = sourcePool.filter((q) => (usageMap[q.id] ?? 0) === minUsage);
                  const picked = lruCandidates[Math.floor(Math.random() * lruCandidates.length)];
                  usedSet.add(picked.id);
                  pickedGlobalIds.push(picked.id);
                  usageMap[picked.id] = nowMs * 1e3 + 999;
                  const shuffledOptions = Array.isArray(picked.options) && picked.options.length >= 2 ? shuffleCopy(picked.options) : void 0;
                  room.boardQuestions[key] = {
                    cellKey: key,
                    categoryId: cat.id,
                    categoryName: cat.name,
                    points: pts,
                    prompt: picked.prompt,
                    answer: picked.answer,
                    acceptedAnswers: picked.acceptedAnswers,
                    ...shuffledOptions ? { options: shuffledOptions } : {},
                    ...picked.flagCode ? { flagCode: picked.flagCode } : {},
                    ...picked.imageUrl ? { imageUrl: picked.imageUrl } : {}
                  };
                  room.board.push({
                    key,
                    categoryId: cat.id,
                    points: pts,
                    used: false,
                    solvedByActorId: null,
                    solvedByLabel: null,
                    outcome: null
                  });
                }
              }
            }
            room.usedQuestionIds = Array.from(usedSet).slice(-5e3);
            room.lastRoundQuestionIds = pickedGlobalIds;
            await db.markQuestionsUsed(pickedGlobalIds, nowMs);
            const lives = room.settings.livesPerActor;
            room.members.forEach((m) => {
              m.score = 0;
              m.lives = lives;
              m.maxLives = lives;
              m.challengeAvailable = true;
            });
            room.teams.red = createTeamState("red", room.teams.red?.name || "Team Rot", lives);
            room.teams.blue = createTeamState("blue", room.teams.blue?.name || "Team Blau", lives);
            room.turnOrder = room.settings.mode === "team" ? ["red", "blue"] : getPlayingMembers(room).map((m) => m.userId);
            room.turnIndex = 0;
            room.roundNumber = 1;
            room.activeQuestion = null;
            room.phase = "playing";
            room.matchId = generateId("mt");
            room.statsRecorded = false;
            const firstLabel = getActorLabel(room, room.turnOrder[0]);
            emitBanner(room, `Das Spiel startet! ${firstLabel} beginnt.`, "info");
            break;
          }
          case "game:pick_cell": {
            if (room.phase !== "playing") break;
            if (room.activeQuestion) {
              return { error: "Es l\xE4uft gerade schon eine Frage.", status: 409 };
            }
            const cellKey = typeof msg.cellKey === "string" ? msg.cellKey : "";
            const actorId = getActorIdForMember(room, member);
            const turnActorId = room.turnOrder[room.turnIndex % room.turnOrder.length];
            if (!actorId || actorId !== turnActorId) {
              return { error: "Du bist gerade nicht an der Reihe.", status: 403 };
            }
            const cell = room.board.find((c) => c.key === cellKey);
            const q = room.boardQuestions[cellKey];
            if (!cell || cell.used || !q) {
              return { error: "Dieses Feld ist bereits gespielt.", status: 409 };
            }
            room.activeQuestion = {
              sourceQuestion: q,
              cellKey: q.cellKey,
              categoryId: q.categoryId,
              categoryName: q.categoryName,
              points: q.points,
              prompt: q.prompt,
              ...q.options && q.options.length >= 2 ? { options: q.options } : {},
              wrongAnswers: [],
              ...q.flagCode ? { flagCode: q.flagCode } : {},
              ...q.imageUrl ? { imageUrl: q.imageUrl } : {},
              stage: "answering",
              originalActorId: actorId,
              actorId,
              actorLabel: getActorLabel(room, actorId),
              actorAvatarNames: getActorAvatarNames(room, actorId),
              actorAvatarUrls: getActorAvatarUrls(room, actorId),
              isSteal: false,
              attemptedActorIds: [],
              deadlineMs: nowMs + room.settings.answerTimeSec * 1e3,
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
              statusMessage: null
            };
            break;
          }
          case "game:submit_answer": {
            if (room.phase !== "playing" || !room.activeQuestion) break;
            const aq = room.activeQuestion;
            if (aq.stage !== "answering") break;
            const actorId = getActorIdForMember(room, member);
            if (!actorId || actorId !== aq.actorId) {
              return { error: "Nur die aktive Person oder das aktive Team darf antworten.", status: 403 };
            }
            const rawAnswer = typeof msg.answer === "string" ? msg.answer.slice(0, 180) : "";
            const answer = rawAnswer.trim();
            if (!answer) {
              return { error: "Bitte gib eine Antwort ein.", status: 400 };
            }
            const correct = isAnswerMatch(answer, aq.sourceQuestion.acceptedAnswers, aq.sourceQuestion.answer);
            if (correct) {
              adjustActorScoreAndLives(room, actorId, aq.points, 0);
              markCellSolved(room, aq.cellKey, actorId, "correct");
              aq.stage = "resolved";
              aq.lastSubmittedAnswer = answer;
              aq.lastSubmittedByName = member.name;
              aq.lastWasCorrect = true;
              aq.lastWasTimeout = false;
              aq.lastVerdict = "correct";
              aq.revealedAnswer = aq.sourceQuestion.answer;
              aq.deadlineMs = nowMs + RESOLVED_DISPLAY_MS;
              aq.statusMessage = `Richtig! +${aq.points} Punkte f\xFCr ${aq.actorLabel}.`;
              emitBanner(room, `${aq.actorLabel} antwortet richtig (+${aq.points})!`, "success");
              await db.incrementUserStats(member.userId, {
                questionsCorrect: 1,
                stealsWon: aq.isSteal ? 1 : 0
              });
            } else {
              processWrongOutcome(room, aq, answer, member.name, false, nowMs);
              await db.incrementUserStats(member.userId, { questionsWrong: 1 });
            }
            break;
          }
          case "game:give_up": {
            if (room.phase !== "playing" || !room.activeQuestion) break;
            const aq = room.activeQuestion;
            if (aq.stage !== "answering") break;
            const actorId = getActorIdForMember(room, member);
            if (!actorId || actorId !== aq.actorId) {
              return { error: "Nur die aktive Person oder das aktive Team darf passen.", status: 403 };
            }
            processWrongOutcome(room, aq, "", member.name, false, nowMs, true);
            await db.incrementUserStats(member.userId, { questionsWrong: 1 });
            break;
          }
          case "game:skip_wrong_review": {
            if (!room.activeQuestion || room.activeQuestion.stage !== "wrong_review") break;
            const aq = room.activeQuestion;
            const actorId = getActorIdForMember(room, member);
            if (user.id === room.hostUserId || actorId === aq.actorId) {
              advanceAfterWrong(room, aq, nowMs);
            }
            break;
          }
          case "game:challenge": {
            if (!room.activeQuestion) break;
            const aq = room.activeQuestion;
            if (aq.stage !== "wrong_review" && aq.stage !== "buzz_open") {
              return { error: "Der Challenge-Joker kann gerade nicht mehr eingesetzt werden.", status: 409 };
            }
            const actorId = getActorIdForMember(room, member);
            const eligibleChallengerId = aq.stage === "buzz_open" ? aq.lastWrongActorId : aq.actorId;
            if (!actorId || !eligibleChallengerId || actorId !== eligibleChallengerId) {
              return { error: "Nur die Person/das Team mit der letzten falschen Antwort darf challengen.", status: 403 };
            }
            if (aq.stage === "buzz_open" && !aq.canChallengeLastWrong) {
              return { error: "F\xFCr diese Antwort ist kein Challenge-Joker m\xF6glich.", status: 409 };
            }
            if (!isActorChallengeAvailable(room, actorId)) {
              return { error: "Kein Challenge-Joker mehr verf\xFCgbar.", status: 409 };
            }
            const hostMember = room.members.find((m) => m.userId === room.hostUserId);
            const hostActorId = hostMember ? getActorIdForMember(room, hostMember) : null;
            let reviewer = hostMember && hostActorId !== actorId ? hostMember : void 0;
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
            aq.stage = "challenge";
            aq.deadlineMs = null;
            aq.challengeReviewerUserId = reviewer?.userId ?? room.hostUserId;
            aq.challengeReviewerName = reviewer?.name ?? "Host";
            aq.statusMessage = `Challenge! ${aq.challengeReviewerName} pr\xFCft die Antwort manuell.`;
            emitBanner(room, `${aq.actorLabel} zieht den Challenge-Joker!`, "info");
            break;
          }
          case "game:resolve_challenge": {
            if (!room.activeQuestion || room.activeQuestion.stage !== "challenge") break;
            const aq = room.activeQuestion;
            if (user.id !== aq.challengeReviewerUserId && user.id !== room.hostUserId) {
              return { error: "Nur der pr\xFCfende Host darf diese Challenge entscheiden.", status: 403 };
            }
            const approved = Boolean(msg.approved);
            const reviewerName = member.name || aq.challengeReviewerName || "Host";
            aq.challengeVerdictBy = reviewerName;
            if (approved) {
              const penalty = Math.floor(aq.points / 2);
              adjustActorScoreAndLives(room, aq.actorId, penalty + aq.points, 1);
              setActorChallengeAvailable(room, aq.actorId, true);
              markCellSolved(room, aq.cellKey, aq.actorId, "correct");
              aq.stage = "resolved";
              aq.lastWasCorrect = true;
              aq.lastVerdict = "challenge_approved";
              aq.revealedAnswer = aq.sourceQuestion.answer;
              aq.deadlineMs = nowMs + CHALLENGE_APPROVED_MS;
              aq.statusMessage = `${reviewerName} hat daf\xFCr entschieden! +${aq.points} Punkte & Joker bleibt erhalten.`;
              emitBanner(
                room,
                `Host hat daf\xFCr entschieden! Challenge f\xFCr ${aq.actorLabel} angenommen (+${aq.points}).`,
                "success"
              );
              const submitter = room.members.find((m) => m.name === aq.lastSubmittedByName);
              const targetIds = getTargetUserIdsForActor(room, aq.actorId, submitter?.userId);
              await Promise.all(
                targetIds.map(
                  (uid) => db.incrementUserStats(uid, {
                    challengesWon: 1,
                    questionsCorrect: 1,
                    questionsWrong: -1,
                    stealsWon: aq.isSteal ? 1 : 0
                  })
                )
              );
            } else {
              setActorChallengeAvailable(room, aq.actorId, false);
              aq.stage = "challenge_result";
              aq.lastWasCorrect = false;
              aq.lastVerdict = "challenge_rejected";
              aq.deadlineMs = nowMs + CHALLENGE_REJECTED_MS;
              aq.statusMessage = `${reviewerName} hat dagegen entschieden! Der Joker von ${aq.actorLabel} ist verbraucht.`;
              emitBanner(
                room,
                `Host hat dagegen entschieden! Challenge von ${aq.actorLabel} abgelehnt.`,
                "error"
              );
              const submitter = room.members.find((m) => m.name === aq.lastSubmittedByName);
              const targetIds = getTargetUserIdsForActor(room, aq.actorId, submitter?.userId);
              await Promise.all(
                targetIds.map((uid) => db.incrementUserStats(uid, { challengesLost: 1 }))
              );
            }
            break;
          }
          case "game:buzz": {
            if (!room.activeQuestion) {
              return { error: "Buzzer ist gerade nicht aktiv.", status: 409 };
            }
            const aq = room.activeQuestion;
            if (aq.stage !== "buzz_open") {
              const winnerLabel = aq.buzzedByActorId ? getActorLabel(room, aq.buzzedByActorId) : aq.stage === "answering" && aq.isSteal ? aq.actorLabel : null;
              return {
                error: winnerLabel ? `Zu langsam! ${winnerLabel} hat zuerst gebuzzert.` : "Buzzer ist gerade nicht aktiv.",
                status: 409
              };
            }
            const actorId = getActorIdForMember(room, member);
            if (!actorId) {
              return { error: "Zuschauer k\xF6nnen nicht buzzern.", status: 403 };
            }
            if (getActorLives(room, actorId) <= 0) {
              return { error: "Du hast keine Leben mehr.", status: 403 };
            }
            if (aq.attemptedActorIds.includes(actorId)) {
              return { error: "Ihr habt diese Frage bereits beantwortet.", status: 409 };
            }
            if (aq.buzzedByActorId) {
              const winnerLabel = getActorLabel(room, aq.buzzedByActorId);
              return {
                error: `Zu langsam! ${winnerLabel} hat zuerst gebuzzert.`,
                status: 409
              };
            }
            const store = getStore();
            const lockKey = buzzLockKey(room.code, aq.cellKey, aq.attemptedActorIds.length);
            const won = await store.set(lockKey, actorId, { nx: true, ex: 30 });
            if (won !== "OK") {
              const lockOwnerId = await store.get(lockKey);
              const winnerLabel = lockOwnerId ? getActorLabel(room, lockOwnerId) : null;
              return {
                error: winnerLabel ? `Zu langsam! ${winnerLabel} hat zuerst gebuzzert.` : "Zu langsam \u2013 jemand anderes hat zuerst gebuzzert!",
                status: 409
              };
            }
            aq.stage = "answering";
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
            aq.deadlineMs = nowMs + room.settings.answerTimeSec * 1e3;
            aq.statusMessage = `${aq.actorLabel} hat zuerst gebuzzert und darf abstauben!`;
            emitBanner(room, `${aq.actorLabel} hat zuerst gebuzzert!`, "info");
            break;
          }
          case "game:skip_question": {
            if (room.hostUserId !== user.id || !room.activeQuestion) break;
            revealUnansweredAndClose(room, room.activeQuestion, nowMs);
            break;
          }
          case "game:end_now": {
            if (room.hostUserId !== user.id || room.phase !== "playing") break;
            room.activeQuestion = null;
            room.phase = "gameover";
            emitBanner(room, "Host hat die Runde beendet.", "info");
            break;
          }
          case "game:return_lobby": {
            if (room.hostUserId !== user.id) break;
            room.activeQuestion = null;
            room.phase = "lobby";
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
              "red",
              room.teams.red?.name || "Team Rot",
              room.settings.livesPerActor
            );
            room.teams.blue = createTeamState(
              "blue",
              room.teams.blue?.name || "Team Blau",
              room.settings.livesPerActor
            );
            emitBanner(room, "Zur\xFCck in der Lobby f\xFCr eine neue Runde!", "info");
            break;
          }
          default:
            return { error: "Unbekannte Aktion.", status: 400 };
        }
        if (room.phase === "gameover" && !room.statsRecorded) {
          await recordMatchAndStatsIfNeeded(room);
        }
        await saveRoom(room);
        return { room: buildSnapshotForUser(room, user.id, allCats, nowMs) };
      });
    } catch (err) {
      if (err instanceof Error && err.message === "ROOM_BUSY") {
        return { error: "Der Raum verarbeitet gerade eine andere Aktion. Bitte kurz erneut versuchen.", status: 409 };
      }
      throw err;
    }
  },
  async syncMemberProfile(user) {
    const store = getStore();
    const code = await store.get(userRoomKey(user.id));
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
    }
  },
  async forceRemoveBannedUser(userId) {
    const store = getStore();
    const code = await store.get(userRoomKey(userId));
    await store.del(userRoomKey(userId));
    if (!code) return;
    try {
      await withRoomLock(code, async () => {
        const room = await loadRoom(code);
        if (!room) return;
        const idx = room.members.findIndex((m) => m.userId === userId);
        if (idx === -1) return;
        const target = room.members[idx];
        if (room.phase === "lobby") {
          room.members.splice(idx, 1);
          if (room.members.length === 0) {
            await Promise.all([
              store.del(roomKey(code)),
              store.hdel(ROOMS_INDEX_KEY, code)
            ]);
            return;
          }
          if (target.isHost) {
            room.members[0].isHost = true;
            room.hostUserId = room.members[0].userId;
          }
          if (room.members.length < 3 && room.settings.mode === "team") {
            room.settings.mode = "ffa";
            room.settings.teamCategoryIds = { red: [], blue: [] };
            room.members.forEach((m) => {
              m.team = null;
            });
          }
          emitBanner(room, `${target.name} wurde gesperrt und entfernt.`, "error");
        } else {
          target.connected = false;
          target.lastSeenMs = 0;
        }
        await saveRoom(room);
      });
    } catch {
    }
  }
};

// server-api/index.ts
var SESSION_COOKIE = "qd_session";
var MAX_AVATAR_BYTES = 1572864;
function sendJson(res, status, payload) {
  res.statusCode = status;
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.setHeader("Cache-Control", "no-store");
  res.end(JSON.stringify(payload));
}
function setSessionCookie(req, res, token) {
  const host = String(req.headers["x-forwarded-host"] ?? req.headers.host ?? "");
  const proto = String(req.headers["x-forwarded-proto"] ?? "");
  const isHttps = proto === "https" || Boolean(process.env.VERCEL);
  const isLocal = host.startsWith("localhost") || host.startsWith("127.0.0.1");
  if (isHttps || isLocal) {
    res.setHeader(
      "Set-Cookie",
      `${SESSION_COOKIE}=${encodeURIComponent(token)}; Path=/; Max-Age=${SESSION_TTL_SECONDS}; HttpOnly; Secure; SameSite=None; Partitioned`
    );
  } else {
    res.setHeader(
      "Set-Cookie",
      `${SESSION_COOKIE}=${encodeURIComponent(token)}; Path=/; Max-Age=${SESSION_TTL_SECONDS}; HttpOnly; SameSite=Lax`
    );
  }
}
function clearSessionCookie(res) {
  res.setHeader(
    "Set-Cookie",
    `${SESSION_COOKIE}=; Path=/; Max-Age=0; HttpOnly; Secure; SameSite=None; Partitioned`
  );
}
async function readJsonBody(req, maxBytes = 512 * 1024) {
  if (req.body && typeof req.body === "object" && !Buffer.isBuffer(req.body)) {
    return req.body;
  }
  if (typeof req.body === "string") {
    if (req.body.length > maxBytes) return {};
    try {
      return JSON.parse(req.body);
    } catch {
      return {};
    }
  }
  const chunks = [];
  let total = 0;
  for await (const chunk of req) {
    const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    total += buf.length;
    if (total > maxBytes) {
      throw new Error("PAYLOAD_TOO_LARGE");
    }
    chunks.push(buf);
  }
  const text = Buffer.concat(chunks).toString("utf8");
  if (!text) return {};
  try {
    return JSON.parse(text);
  } catch {
    return {};
  }
}
function checkCsrf(req) {
  const method = (req.method ?? "GET").toUpperCase();
  if (!["POST", "PUT", "PATCH", "DELETE"].includes(method)) return true;
  if (req.headers["x-requested-with"] === "QuizDuell") return true;
  const origin = req.headers.origin;
  const host = String(req.headers["x-forwarded-host"] ?? req.headers.host ?? "");
  if (origin && host) {
    try {
      return new URL(origin).host === host;
    } catch {
      return false;
    }
  }
  return false;
}
function formatBanMessage(ban) {
  const reasonPart = ban.reason ? ` Grund: ${ban.reason}` : "";
  if (ban.permanent) {
    return `Dein Account wurde permanent gesperrt.${reasonPart}`;
  }
  if (ban.until) {
    const formatted = new Date(ban.until).toLocaleString("de-DE", {
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit"
    });
    return `Dein Account ist bis ${formatted} gesperrt.${reasonPart}`;
  }
  return `Dein Account ist gesperrt.${reasonPart}`;
}
async function getSession(req) {
  const cookies = parseCookieHeader(req.headers.cookie);
  const token = cookies[SESSION_COOKIE];
  const state = await db.getSessionState(token);
  return { user: state.user, token, bannedInfo: state.bannedInfo };
}
function parsePointValue(val) {
  const n = Number(val);
  if (POINT_VALUES.includes(n)) return n;
  return null;
}
function parseAcceptedAnswers(raw) {
  if (Array.isArray(raw)) {
    return raw.filter((item) => typeof item === "string").map((s) => sanitizeString(s, 120)).filter(Boolean).slice(0, 20);
  }
  if (typeof raw === "string") {
    return raw.split(/[,;\n]+/).map((s) => sanitizeString(s, 120)).filter(Boolean).slice(0, 20);
  }
  return [];
}
function sanitizeFlagCode(raw) {
  if (typeof raw !== "string") return null;
  const cleaned = raw.trim().toLowerCase();
  return /^[a-z]{2}$/.test(cleaned) ? cleaned : null;
}
function parseOptions(raw) {
  if (!Array.isArray(raw)) return void 0;
  const cleaned = Array.from(
    new Set(
      raw.filter((item) => typeof item === "string").map((s) => sanitizeString(s, 100)).filter(Boolean)
    )
  ).slice(0, 4);
  return cleaned.length >= 2 ? cleaned : void 0;
}
function sanitizeImageUrl(raw) {
  if (typeof raw !== "string") return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (trimmed.startsWith("/assets/") && !trimmed.includes("..") && trimmed.length <= 400) {
    return trimmed;
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== "https:") return null;
    if (trimmed.length > 500) return null;
    return parsed.toString();
  } catch {
    return null;
  }
}
function validateAvatarDataUrl(dataUrl) {
  if (typeof dataUrl !== "string") {
    return { ok: false, error: "Bitte w\xE4hle eine g\xFCltige Bild- oder GIF-Datei aus." };
  }
  const match = dataUrl.match(/^data:(image\/(?:png|jpeg|webp|gif));base64,([A-Za-z0-9+/=]+)$/);
  if (!match) {
    return { ok: false, error: "Nur PNG, JPG, WebP oder GIF werden unterst\xFCtzt (kein SVG)." };
  }
  const declaredMime = match[1];
  const base64 = match[2];
  const buf = Buffer.from(base64, "base64");
  if (buf.length < 12) {
    return { ok: false, error: "Die ausgew\xE4hlte Datei ist besch\xE4digt." };
  }
  if (buf.length > MAX_AVATAR_BYTES) {
    return { ok: false, error: "Das Bild oder GIF darf maximal 1,5 MB gro\xDF sein." };
  }
  let detectedMime = null;
  if (buf[0] === 137 && buf[1] === 80 && buf[2] === 78 && buf[3] === 71 && buf[4] === 13 && buf[5] === 10 && buf[6] === 26 && buf[7] === 10) {
    detectedMime = "image/png";
  } else if (buf[0] === 255 && buf[1] === 216 && buf[2] === 255) {
    detectedMime = "image/jpeg";
  } else if (buf[0] === 71 && buf[1] === 73 && buf[2] === 70 && buf[3] === 56 && (buf[4] === 55 || buf[4] === 57) && buf[5] === 97) {
    detectedMime = "image/gif";
  } else if (buf[0] === 82 && buf[1] === 73 && buf[2] === 70 && buf[3] === 70 && buf[8] === 87 && buf[9] === 69 && buf[10] === 66 && buf[11] === 80) {
    detectedMime = "image/webp";
  }
  if (!detectedMime || detectedMime !== declaredMime) {
    return { ok: false, error: "Der Dateiinhalt entspricht keinem g\xFCltigen PNG-, JPG-, WebP- oder GIF-Bild." };
  }
  return { ok: true, mime: detectedMime, base64: buf.toString("base64") };
}
function getClientIp(req) {
  const fwd = req.headers["x-forwarded-for"];
  const raw = Array.isArray(fwd) ? fwd[0] : fwd;
  if (raw) {
    const first = raw.split(",")[0]?.trim();
    if (first) return first.slice(0, 64);
  }
  return (req.socket?.remoteAddress ?? "unknown").slice(0, 64);
}
async function checkRateLimit(bucket, identifier, limit, windowSec) {
  const safeId = identifier.toLowerCase().replace(/[^a-z0-9._:@-]/g, "_").slice(0, 80);
  const key = `qd:rl:${bucket}:${safeId}`;
  const store = getStore();
  const count = await store.incr(key);
  if (count === 1) {
    await store.expire(key, windowSec);
  }
  return count <= limit;
}
function normalizePathname(rawUrl) {
  const parsed = new URL(rawUrl ?? "/", "http://localhost");
  const rewrittenPath = parsed.searchParams.get("__path");
  let p = rewrittenPath !== null ? `/api/${rewrittenPath.replace(/^\/+/, "")}` : parsed.pathname;
  if (p.length > 1 && p.endsWith("/")) p = p.slice(0, -1);
  return p;
}
async function handler(req, res) {
  try {
    const method = (req.method ?? "GET").toUpperCase();
    const pathname = normalizePathname(req.url);
    const avatarGetMatch = pathname.match(/^\/api\/avatars\/([^/]+)$/);
    if (avatarGetMatch && method === "GET") {
      const userId = decodeURIComponent(avatarGetMatch[1]);
      if (!/^usr_[a-zA-Z0-9_-]{4,64}$/.test(userId)) {
        res.statusCode = 404;
        res.end();
        return;
      }
      const avatar = await db.getUserAvatar(userId);
      if (!avatar) {
        res.statusCode = 404;
        res.end();
        return;
      }
      const buf = Buffer.from(avatar.base64, "base64");
      res.statusCode = 200;
      res.setHeader("Content-Type", avatar.mime);
      res.setHeader("Content-Length", String(buf.length));
      res.setHeader("X-Content-Type-Options", "nosniff");
      res.setHeader("Content-Security-Policy", "default-src 'none'");
      res.setHeader("Cache-Control", "public, max-age=31536000, immutable");
      res.end(buf);
      return;
    }
    if (!checkCsrf(req)) {
      sendJson(res, 403, { error: "Ung\xFCltige Anfragequelle." });
      return;
    }
    if (pathname === "/api/auth/me" && method === "GET") {
      const hasAdmin = await db.hasAdminUser();
      const { user: user2, bannedInfo: bannedInfo2 } = await getSession(req);
      if (bannedInfo2) {
        clearSessionCookie(res);
        sendJson(res, 200, {
          user: null,
          activeRoomCode: null,
          hasAdmin,
          openReportCount: 0,
          banNotice: formatBanMessage(bannedInfo2)
        });
        return;
      }
      if (!user2) {
        sendJson(res, 200, { user: null, activeRoomCode: null, hasAdmin, openReportCount: 0 });
        return;
      }
      const [activeRoomCode, openReportCount] = await Promise.all([
        gameManager.getUserActiveRoomCode(user2.id),
        canViewModeration(user2.role) ? db.countOpenReports() : Promise.resolve(0)
      ]);
      sendJson(res, 200, { user: user2, activeRoomCode, hasAdmin, openReportCount });
      return;
    }
    if (pathname === "/api/auth/register" && method === "POST") {
      const ip = getClientIp(req);
      if (!await checkRateLimit("register", ip, 8, 15 * 60)) {
        sendJson(res, 429, {
          error: "Zu viele Registrierungsversuche. Bitte warte einige Minuten und versuche es erneut."
        });
        return;
      }
      const body = await readJsonBody(req);
      const name = sanitizeString(body.name, 40);
      const username = sanitizeString(body.username, 28);
      const password = typeof body.password === "string" ? body.password : "";
      if (name.length < 2) {
        sendJson(res, 400, { error: "Bitte gib deinen Namen ein (mindestens 2 Zeichen)." });
        return;
      }
      if (!/^[a-zA-Z0-9._-]{3,28}$/.test(username)) {
        sendJson(res, 400, {
          error: "Benutzername: 3\u201328 Zeichen (Buchstaben, Zahlen, Punkt, Unterstrich oder Bindestrich)."
        });
        return;
      }
      if (password.length < 6 || password.length > 128) {
        sendJson(res, 400, { error: "Passwort muss zwischen 6 und 128 Zeichen lang sein." });
        return;
      }
      try {
        const user2 = await db.createUser(name, username, password);
        const token = generateSessionToken();
        await db.createSession(token, user2.id);
        setSessionCookie(req, res, token);
        const openReportCount = canViewModeration(user2.role) ? await db.countOpenReports() : 0;
        sendJson(res, 201, { user: user2, activeRoomCode: null, openReportCount });
      } catch (err) {
        if (err instanceof Error && err.message === "USERNAME_EXISTS") {
          sendJson(res, 409, { error: "Dieser Benutzername ist bereits vergeben." });
          return;
        }
        throw err;
      }
      return;
    }
    if (pathname === "/api/auth/login" && method === "POST") {
      const body = await readJsonBody(req);
      const username = sanitizeString(body.username, 28);
      const password = typeof body.password === "string" ? body.password : "";
      if (!username || !password) {
        sendJson(res, 400, { error: "Bitte Benutzername und Passwort eingeben." });
        return;
      }
      const ip = getClientIp(req);
      const [ipOk, userOk] = await Promise.all([
        checkRateLimit("login_ip", ip, 25, 5 * 60),
        checkRateLimit("login_user", `${ip}:${username}`, 12, 5 * 60)
      ]);
      if (!ipOk || !userOk) {
        sendJson(res, 429, {
          error: "Zu viele Anmeldeversuche. Bitte warte kurz und versuche es erneut."
        });
        return;
      }
      const stored = await db.getUserByUsername(username);
      if (!stored || !await verifyPassword(password, stored.passwordHash)) {
        sendJson(res, 401, { error: "Benutzername oder Passwort falsch." });
        return;
      }
      const ban = getActiveBanInfo(stored);
      if (ban.banned) {
        sendJson(res, 403, { error: formatBanMessage(ban) });
        return;
      }
      const token = generateSessionToken();
      await db.createSession(token, stored.id);
      setSessionCookie(req, res, token);
      const user2 = db.toPublic(stored);
      const [activeRoomCode, openReportCount] = await Promise.all([
        gameManager.getUserActiveRoomCode(user2.id),
        canViewModeration(user2.role) ? db.countOpenReports() : Promise.resolve(0)
      ]);
      sendJson(res, 200, { user: user2, activeRoomCode, openReportCount });
      return;
    }
    if (pathname === "/api/auth/logout" && method === "POST") {
      const { token } = await getSession(req);
      await db.deleteSession(token);
      clearSessionCookie(res);
      sendJson(res, 200, { ok: true });
      return;
    }
    const { user, bannedInfo } = await getSession(req);
    if (bannedInfo) {
      clearSessionCookie(res);
      sendJson(res, 403, { error: formatBanMessage(bannedInfo), banned: true });
      return;
    }
    if (!user) {
      sendJson(res, 401, { error: "Bitte melde dich zuerst an." });
      return;
    }
    if (pathname === "/api/account/profile" && method === "PATCH") {
      const body = await readJsonBody(req);
      const currentPassword = typeof body.currentPassword === "string" ? body.currentPassword : "";
      const newPassword = typeof body.newPassword === "string" ? body.newPassword : "";
      const updates = {};
      if (body.name !== void 0) {
        const cleanName = sanitizeString(body.name, 40);
        if (cleanName.length < 2) {
          sendJson(res, 400, { error: "Name muss mindestens 2 Zeichen lang sein." });
          return;
        }
        updates.name = cleanName;
      }
      if (newPassword) {
        if (newPassword.length < 6 || newPassword.length > 128) {
          sendJson(res, 400, { error: "Neues Passwort muss 6\u2013128 Zeichen lang sein." });
          return;
        }
        const stored = await db.getUserById(user.id);
        if (!stored) {
          sendJson(res, 404, { error: "Account nicht gefunden." });
          return;
        }
        if (!await verifyPassword(currentPassword, stored.passwordHash)) {
          sendJson(res, 401, { error: "Aktuelles Passwort stimmt nicht." });
          return;
        }
        updates.newPassword = newPassword;
      }
      const updated = await db.updateUserProfile(user.id, updates);
      if (!updated) {
        sendJson(res, 404, { error: "Account nicht gefunden." });
        return;
      }
      await gameManager.syncMemberProfile(updated);
      sendJson(res, 200, { user: updated });
      return;
    }
    if (pathname === "/api/account/avatar" && method === "POST") {
      if (!await checkRateLimit("avatar", user.id, 12, 10 * 60)) {
        sendJson(res, 429, {
          error: "Zu viele Bild-Uploads in kurzer Zeit. Bitte warte einige Minuten."
        });
        return;
      }
      let body;
      try {
        body = await readJsonBody(req, 25e5);
      } catch {
        sendJson(res, 413, { error: "Das Bild oder GIF ist zu gro\xDF (maximal 1,5 MB)." });
        return;
      }
      const validated = validateAvatarDataUrl(body.dataUrl);
      if (!validated.ok) {
        sendJson(res, 400, { error: validated.error });
        return;
      }
      const updated = await db.setUserAvatar(user.id, validated.mime, validated.base64);
      if (!updated) {
        sendJson(res, 404, { error: "Account nicht gefunden." });
        return;
      }
      await gameManager.syncMemberProfile(updated);
      sendJson(res, 200, { user: updated });
      return;
    }
    if (pathname === "/api/account/avatar" && method === "DELETE") {
      const updated = await db.removeUserAvatar(user.id);
      if (!updated) {
        sendJson(res, 404, { error: "Account nicht gefunden." });
        return;
      }
      await gameManager.syncMemberProfile(updated);
      sendJson(res, 200, { user: updated });
      return;
    }
    if (pathname === "/api/account/warnings/ack" && method === "POST") {
      const updated = await db.acknowledgeWarnings(user.id);
      if (!updated) {
        sendJson(res, 404, { error: "Account nicht gefunden." });
        return;
      }
      sendJson(res, 200, { user: updated });
      return;
    }
    if (pathname === "/api/reports" && method === "POST") {
      if (!await checkRateLimit("reports", user.id, 10, 10 * 60)) {
        sendJson(res, 429, {
          error: "Zu viele Meldungen in kurzer Zeit. Bitte warte einige Minuten."
        });
        return;
      }
      const body = await readJsonBody(req);
      const reportedUserId = sanitizeString(body.reportedUserId, 64);
      const reason = typeof body.reason === "string" ? body.reason : "";
      const details = sanitizeString(body.details, 400);
      const roomCode = typeof body.roomCode === "string" && /^\d{6}$/.test(body.roomCode) ? body.roomCode : null;
      if (!reportedUserId || reportedUserId === user.id) {
        sendJson(res, 400, { error: "Du kannst dich nicht selbst melden." });
        return;
      }
      if (!REPORT_REASONS.includes(reason)) {
        sendJson(res, 400, { error: "Bitte w\xE4hle einen g\xFCltigen Meldegrund." });
        return;
      }
      if (reason === "Sonstiges" && details.length < 3) {
        sendJson(res, 400, { error: "Bitte gib bei \u201ESonstiges\u201C eine kurze Begr\xFCndung ein." });
        return;
      }
      const targetStored = await db.getUserById(reportedUserId);
      if (!targetStored) {
        sendJson(res, 404, { error: "Der gemeldete Spieler wurde nicht gefunden." });
        return;
      }
      if (targetStored.usernameLower === FOUNDER_USERNAME_LOWER) {
        sendJson(res, 400, { error: "Der Founder kann nicht gemeldet werden." });
        return;
      }
      const report = await db.createReport({
        reporter: user,
        reported: db.toPublic(targetStored),
        roomCode,
        reason,
        details
      });
      sendJson(res, 201, { report });
      return;
    }
    if (pathname === "/api/categories" && method === "GET") {
      const [cats, questions] = await Promise.all([db.listCategories(), db.listQuestions()]);
      const categories = cats.map((c) => ({
        ...c,
        questionCount: questions.filter((q) => q.categoryId === c.id).length
      }));
      sendJson(res, 200, { categories });
      return;
    }
    if (pathname === "/api/leaderboard" && method === "GET") {
      const [leaderboard, myStats, recentMatches] = await Promise.all([
        db.getLeaderboard(25),
        db.getUserStats(user.id),
        db.listRecentMatches(20)
      ]);
      sendJson(res, 200, { leaderboard, myStats, recentMatches });
      return;
    }
    if (pathname === "/api/rooms" && method === "POST") {
      const code = await gameManager.createRoomForUser(user);
      sendJson(res, 201, { code });
      return;
    }
    if (pathname === "/api/rooms/public" && method === "GET") {
      const rooms = await gameManager.listPublicRooms();
      sendJson(res, 200, { rooms });
      return;
    }
    const roomStateMatch = pathname.match(/^\/api\/rooms\/(\d{6})\/state$/);
    if (roomStateMatch && method === "GET") {
      const sinceRaw = new URL(req.url ?? "/", "http://localhost").searchParams.get("sinceVersion");
      const sinceParsed = sinceRaw !== null && /^\d+$/.test(sinceRaw) ? Number(sinceRaw) : void 0;
      const result = await gameManager.getRoomSnapshot(roomStateMatch[1], user, sinceParsed);
      if (result.error) {
        sendJson(res, result.status ?? 404, { error: result.error });
        return;
      }
      if (result.unchanged) {
        sendJson(res, 200, {
          unchanged: true,
          version: result.version,
          serverTimeMs: result.serverTimeMs,
          warnings: user.warnings
        });
        return;
      }
      sendJson(res, 200, {
        room: result.room,
        warnings: user.warnings
      });
      return;
    }
    const roomJoinMatch = pathname.match(/^\/api\/rooms\/(\d{6})\/join$/);
    if (roomJoinMatch && method === "POST") {
      const result = await gameManager.joinRoom(roomJoinMatch[1], user);
      if (result.error) {
        sendJson(res, result.status ?? 400, { error: result.error });
        return;
      }
      sendJson(res, 200, { room: result.room, warnings: user.warnings });
      return;
    }
    const roomActionMatch = pathname.match(/^\/api\/rooms\/(\d{6})\/action$/);
    if (roomActionMatch && method === "POST") {
      const body = await readJsonBody(req);
      const result = await gameManager.performAction(roomActionMatch[1], user, body);
      if (result.error) {
        sendJson(res, result.status ?? 400, { error: result.error });
        return;
      }
      if (result.left) {
        sendJson(res, 200, { left: true });
        return;
      }
      sendJson(res, 200, { room: result.room, warnings: user.warnings });
      return;
    }
    const roomExistsMatch = pathname.match(/^\/api\/rooms\/([^/]+)$/);
    if (roomExistsMatch && method === "GET") {
      const code = sanitizeString(roomExistsMatch[1], 10);
      if (!/^\d{6}$/.test(code) || !await gameManager.roomExists(code)) {
        sendJson(res, 404, { error: "Raum wurde nicht gefunden." });
        return;
      }
      sendJson(res, 200, { exists: true, code });
      return;
    }
    if (pathname.startsWith("/api/admin")) {
      if (!canViewModeration(user.role)) {
        sendJson(res, 403, { error: "Moderator- oder Admin-Rechte erforderlich." });
        return;
      }
      if (pathname === "/api/admin/overview" && method === "GET") {
        const reports = await db.listReports();
        const openReportCount = reports.filter((r) => r.status === "open").length;
        if (canManageAccounts(user.role)) {
          const [users, categories, questions] = await Promise.all([
            db.listPublicUsers(),
            db.listCategories(),
            db.listQuestions()
          ]);
          sendJson(res, 200, { users, categories, questions, reports, openReportCount });
        } else {
          sendJson(res, 200, { users: [], categories: [], questions: [], reports, openReportCount });
        }
        return;
      }
      if (pathname === "/api/admin/reports" && method === "GET") {
        const reports = await db.listReports();
        sendJson(res, 200, {
          reports,
          openReportCount: reports.filter((r) => r.status === "open").length
        });
        return;
      }
      if (pathname === "/api/admin/audit" && method === "GET") {
        const logs = await db.listAuditLogs(60);
        sendJson(res, 200, { logs });
        return;
      }
      if (pathname === "/api/admin/rooms" && method === "GET") {
        if (!canManageRooms(user.role)) {
          sendJson(res, 403, { error: "Nur Admin, Manager und Founder d\xFCrfen R\xE4ume verwalten." });
          return;
        }
        const rooms = await gameManager.listAllRoomsForAdmin();
        sendJson(res, 200, { rooms });
        return;
      }
      const adminRoomDeleteMatch = pathname.match(/^\/api\/admin\/rooms\/(\d{6})$/);
      if (adminRoomDeleteMatch && method === "DELETE") {
        if (!canManageRooms(user.role)) {
          sendJson(res, 403, { error: "Nur Admin, Manager und Founder d\xFCrfen R\xE4ume beenden und l\xF6schen." });
          return;
        }
        const code = adminRoomDeleteMatch[1];
        const result = await gameManager.deleteRoom(code);
        if (result.deleted) {
          await db.addAuditLog({
            action: "room_delete",
            actor: user,
            targetLabel: `Raum ${code}`,
            details: `Beendet & gel\xF6scht (Host: ${result.hostName ?? "Unbekannt"}, ${result.memberCount ?? 0} Spieler, Phase: ${result.phase ?? "unbekannt"})`
          });
        }
        sendJson(res, 200, { ok: true, code, deleted: result.deleted });
        return;
      }
      const reportResolveMatch = pathname.match(/^\/api\/admin\/reports\/([^/]+)\/resolve$/);
      if (reportResolveMatch && method === "POST") {
        const reportId = sanitizeString(reportResolveMatch[1], 64);
        const body = await readJsonBody(req);
        const decision = typeof body.decision === "string" ? body.decision : null;
        const note = sanitizeString(body.note, 300);
        const durationHoursRaw = Number(body.durationHours);
        if (!decision || !["dismiss", "warn", "temp_ban", "perm_ban"].includes(decision)) {
          sendJson(res, 400, { error: "Ung\xFCltige Entscheidung." });
          return;
        }
        const report = await db.getReportById(reportId);
        if (!report) {
          sendJson(res, 404, { error: "Meldung nicht gefunden." });
          return;
        }
        if (report.status !== "open") {
          sendJson(res, 409, { error: "Diese Meldung wurde bereits bearbeitet." });
          return;
        }
        if (decision !== "dismiss") {
          const targetStored = await db.getUserById(report.reportedUserId);
          if (targetStored) {
            const targetPub = db.toPublic(targetStored);
            if (!canModerateTarget(user.role, targetPub.role, targetPub.username)) {
              sendJson(res, 403, {
                error: "Deine Rolle hat keine Berechtigung, diesen Account zu sanktionieren."
              });
              return;
            }
            const reasonText = note || `${report.reason}${report.details ? `: ${report.details}` : ""}`;
            if (decision === "warn") {
              await db.issueWarning(targetPub.id, reasonText, `${user.name} (${user.role})`);
            } else if (decision === "temp_ban") {
              const durationHours = Number.isFinite(durationHoursRaw) && durationHoursRaw >= 1 ? Math.min(24 * 365, Math.round(durationHoursRaw)) : 24;
              await db.applyBan(targetPub.id, {
                permanent: false,
                durationHours,
                reason: reasonText
              });
              await gameManager.forceRemoveBannedUser(targetPub.id);
            } else if (decision === "perm_ban") {
              await db.applyBan(targetPub.id, {
                permanent: true,
                reason: reasonText
              });
              await gameManager.forceRemoveBannedUser(targetPub.id);
            }
          }
        }
        const resolved = await db.markReportResolved(reportId, decision, user, note);
        await db.addAuditLog({
          action: "report_resolve",
          actor: user,
          targetLabel: `${report.reportedName} (@${report.reportedUsername})`,
          details: `Entscheidung: ${decision}${note ? ` \u2014 ${note}` : ""}`
        });
        const openReportCount = await db.countOpenReports();
        sendJson(res, 200, { report: resolved, openReportCount });
        return;
      }
      const deleteWarningMatch = pathname.match(/^\/api\/admin\/users\/([^/]+)\/warnings\/([^/]+)$/);
      if (deleteWarningMatch && method === "DELETE") {
        if (!canDeleteSanctions(user.role)) {
          sendJson(res, 403, { error: "Nur Founder und Manager d\xFCrfen Verwarnungen l\xF6schen." });
          return;
        }
        const targetId = sanitizeString(deleteWarningMatch[1], 64);
        const warningId = sanitizeString(deleteWarningMatch[2], 64);
        const result = await db.deleteWarning(targetId, warningId);
        if (!result.user || !result.removed) {
          sendJson(res, 404, { error: "Verwarnung oder Account nicht gefunden." });
          return;
        }
        await db.addAuditLog({
          action: "sanction_delete",
          actor: user,
          targetLabel: `${result.user.name} (@${result.user.username})`,
          details: `Verwarnung gel\xF6scht: ${result.removed.reason}`
        });
        sendJson(res, 200, { user: result.user });
        return;
      }
      const deleteBanMatch = pathname.match(/^\/api\/admin\/users\/([^/]+)\/ban$/);
      if (deleteBanMatch && method === "DELETE") {
        if (!canDeleteSanctions(user.role)) {
          sendJson(res, 403, { error: "Nur Founder und Manager d\xFCrfen Sperren l\xF6schen." });
          return;
        }
        const targetId = sanitizeString(deleteBanMatch[1], 64);
        const targetStored = await db.getUserById(targetId);
        if (!targetStored) {
          sendJson(res, 404, { error: "Account nicht gefunden." });
          return;
        }
        const updated = await db.unbanUser(targetId);
        if (!updated) {
          sendJson(res, 404, { error: "Account nicht gefunden." });
          return;
        }
        await db.addAuditLog({
          action: "sanction_delete",
          actor: user,
          targetLabel: `${updated.name} (@${updated.username})`,
          details: "Sperre nachtr\xE4glich gel\xF6scht"
        });
        sendJson(res, 200, { user: updated });
        return;
      }
      const deleteReportMatch = pathname.match(/^\/api\/admin\/reports\/([^/]+)$/);
      if (deleteReportMatch && method === "DELETE") {
        if (!canDeleteSanctions(user.role)) {
          sendJson(res, 403, { error: "Nur Founder und Manager d\xFCrfen Beschwerden/Sanktionen l\xF6schen." });
          return;
        }
        const reportId = sanitizeString(deleteReportMatch[1], 64);
        const deleted = await db.deleteReport(reportId);
        if (!deleted) {
          sendJson(res, 404, { error: "Meldung nicht gefunden." });
          return;
        }
        await db.addAuditLog({
          action: "sanction_delete",
          actor: user,
          targetLabel: `${deleted.reportedName} (@${deleted.reportedUsername})`,
          details: `Meldung/Sanktionseintrag gel\xF6scht (${deleted.reason}, Status: ${deleted.status})`
        });
        const openReportCount = await db.countOpenReports();
        sendJson(res, 200, { ok: true, openReportCount });
        return;
      }
      if (!canManageAccounts(user.role) && !canManageContent(user.role)) {
        sendJson(res, 403, { error: "F\xFCr diesen Bereich sind Admin-Rechte erforderlich." });
        return;
      }
      const adminUserMatch = pathname.match(/^\/api\/admin\/users\/([^/]+)$/);
      if (adminUserMatch) {
        const id = sanitizeString(adminUserMatch[1], 64);
        const targetStored = await db.getUserById(id);
        if (!targetStored) {
          sendJson(res, 404, { error: "Account nicht gefunden." });
          return;
        }
        const targetPub = db.toPublic(targetStored);
        if (method === "PATCH") {
          const body = await readJsonBody(req);
          const updates = {};
          if (targetPub.username.toLowerCase() === FOUNDER_USERNAME_LOWER && user.role !== "founder") {
            sendJson(res, 403, { error: "Der Founder-Account kann nicht ver\xE4ndert werden." });
            return;
          }
          if (body.role !== void 0) {
            if (!canAssignRoles(user.role)) {
              sendJson(res, 403, {
                error: "Nur Founder und Manager d\xFCrfen Rollen vergeben oder entziehen."
              });
              return;
            }
            if (!isValidUserRole(body.role)) {
              sendJson(res, 400, { error: "Ung\xFCltige Rolle." });
              return;
            }
            if (targetPub.username.toLowerCase() === FOUNDER_USERNAME_LOWER) {
              sendJson(res, 403, { error: "Die Founder-Rolle von Beolerger kann nicht ge\xE4ndert werden." });
              return;
            }
            const allowed = getAssignableRoles(user.role);
            if (!allowed.includes(body.role)) {
              sendJson(res, 403, { error: "Du darfst diese Rolle nicht vergeben." });
              return;
            }
            if (!canModerateTarget(user.role, targetPub.role, targetPub.username)) {
              sendJson(res, 403, { error: "Du darfst die Rolle dieses Accounts nicht \xE4ndern." });
              return;
            }
            updates.role = body.role;
          }
          const hasOtherMutation = body.name !== void 0 || typeof body.newPassword === "string" && body.newPassword.length > 0 || body.unban === true || body.warnReason !== void 0 || body.banMode !== void 0;
          if (hasOtherMutation && targetPub.id !== user.id) {
            if (!canModerateTarget(user.role, targetPub.role, targetPub.username)) {
              sendJson(res, 403, {
                error: "Deine Rolle hat keine Berechtigung, diesen Account zu bearbeiten."
              });
              return;
            }
          }
          if (body.name !== void 0) {
            const cleanName = sanitizeString(body.name, 40);
            if (cleanName.length < 2) {
              sendJson(res, 400, { error: "Name zu kurz." });
              return;
            }
            updates.name = cleanName;
          }
          if (typeof body.newPassword === "string" && body.newPassword.length > 0) {
            if (body.newPassword.length < 6 || body.newPassword.length > 128) {
              sendJson(res, 400, { error: "Passwort muss 6\u2013128 Zeichen lang sein." });
              return;
            }
            updates.newPassword = body.newPassword;
          }
          if (body.unban === true) {
            updates.unban = true;
          }
          let updatedUser = targetPub;
          if (Object.keys(updates).length > 0) {
            const result = await db.adminUpdateUser(id, updates);
            if (!result.user) {
              sendJson(res, 404, { error: "Account nicht gefunden." });
              return;
            }
            updatedUser = result.user;
            await gameManager.syncMemberProfile(updatedUser);
            if (updates.role !== void 0 && updates.role !== targetPub.role) {
              await db.addAuditLog({
                action: "role_change",
                actor: user,
                targetLabel: `${updatedUser.name} (@${updatedUser.username})`,
                details: `Rolle: ${targetPub.role} \u2192 ${updates.role}`
              });
            }
            if (updates.unban) {
              await db.addAuditLog({
                action: "user_unban",
                actor: user,
                targetLabel: `${updatedUser.name} (@${updatedUser.username})`,
                details: "Sperre aufgehoben"
              });
            }
          }
          if (typeof body.warnReason === "string" && body.warnReason.trim().length > 0) {
            const cleanWarn = sanitizeString(body.warnReason, 300);
            const warned = await db.issueWarning(
              id,
              cleanWarn,
              `${user.name} (${user.role})`
            );
            if (warned) {
              updatedUser = warned;
              await db.addAuditLog({
                action: "user_warn",
                actor: user,
                targetLabel: `${updatedUser.name} (@${updatedUser.username})`,
                details: `Verwarnung: ${cleanWarn}`
              });
            }
          }
          if (body.banMode === "temp" || body.banMode === "perm") {
            const banReason = sanitizeString(body.banReason, 300) || "Sperre durch Administration.";
            const durationHours = Number(body.durationHours);
            const safeHours = Number.isFinite(durationHours) ? durationHours : 24;
            const banned = await db.applyBan(id, {
              permanent: body.banMode === "perm",
              durationHours: safeHours,
              reason: banReason
            });
            if (banned) {
              updatedUser = banned;
              await gameManager.forceRemoveBannedUser(id);
              await db.addAuditLog({
                action: "user_ban",
                actor: user,
                targetLabel: `${updatedUser.name} (@${updatedUser.username})`,
                details: body.banMode === "perm" ? `Permanente Sperre \u2014 ${banReason}` : `Tempor\xE4re Sperre (${Math.round(safeHours)} Std.) \u2014 ${banReason}`
              });
            }
          }
          sendJson(res, 200, { user: updatedUser });
          return;
        }
        if (method === "DELETE") {
          if (id === user.id) {
            sendJson(res, 400, { error: "Du kannst deinen eigenen Account hier nicht l\xF6schen." });
            return;
          }
          if (!canModerateTarget(user.role, targetPub.role, targetPub.username)) {
            sendJson(res, 403, { error: "Du darfst diesen Account nicht l\xF6schen." });
            return;
          }
          const result = await db.deleteUser(id);
          if (!result.ok) {
            sendJson(res, 400, { error: "Account konnte nicht gel\xF6scht werden." });
            return;
          }
          await gameManager.forceRemoveBannedUser(id);
          await db.addAuditLog({
            action: "user_delete",
            actor: user,
            targetLabel: `${targetPub.name} (@${targetPub.username})`,
            details: "Account dauerhaft gel\xF6scht"
          });
          sendJson(res, 200, { ok: true });
          return;
        }
      }
      if (pathname === "/api/admin/categories" && method === "POST") {
        const body = await readJsonBody(req);
        const name = sanitizeString(body.name, 40);
        if (name.length < 2) {
          sendJson(res, 400, { error: "Kategoriename muss mindestens 2 Zeichen lang sein." });
          return;
        }
        const category = await db.createCategory(name);
        sendJson(res, 201, { category });
        return;
      }
      const adminCatMatch = pathname.match(/^\/api\/admin\/categories\/([^/]+)$/);
      if (adminCatMatch) {
        const id = sanitizeString(adminCatMatch[1], 64);
        if (method === "PATCH") {
          const body = await readJsonBody(req);
          const name = sanitizeString(body.name, 40);
          if (name.length < 2) {
            sendJson(res, 400, { error: "Kategoriename muss mindestens 2 Zeichen lang sein." });
            return;
          }
          const category = await db.updateCategory(id, name);
          if (!category) {
            sendJson(res, 404, { error: "Kategorie nicht gefunden." });
            return;
          }
          sendJson(res, 200, { category });
          return;
        }
        if (method === "DELETE") {
          const catsBefore = await db.listCategories();
          const targetCat = catsBefore.find((c) => c.id === id);
          const ok = await db.deleteCategory(id);
          if (!ok) {
            sendJson(res, 404, { error: "Kategorie nicht gefunden." });
            return;
          }
          await db.addAuditLog({
            action: "category_delete",
            actor: user,
            targetLabel: targetCat?.name ?? id,
            details: "Kategorie samt zugeh\xF6rigen Fragen gel\xF6scht"
          });
          sendJson(res, 200, { ok: true });
          return;
        }
      }
      if (pathname === "/api/admin/export-questions" && method === "GET") {
        const exported = await db.exportQuestionBank();
        sendJson(res, 200, exported);
        return;
      }
      if (pathname === "/api/admin/import-questions" && method === "POST") {
        if (!await checkRateLimit("qimport", user.id, 10, 10 * 60)) {
          sendJson(res, 429, { error: "Zu viele Importe in kurzer Zeit. Bitte kurz warten." });
          return;
        }
        const body = await readJsonBody(req, 1024 * 1024);
        if (!Array.isArray(body.questions) && !Array.isArray(body.categories)) {
          sendJson(res, 400, { error: "Ung\xFCltiges JSON-Format. Erwartet \u201Ecategories\u201C und/oder \u201Equestions\u201C." });
          return;
        }
        const result = await db.importQuestionBank({
          categories: Array.isArray(body.categories) ? body.categories : void 0,
          questions: Array.isArray(body.questions) ? body.questions : void 0
        });
        await db.addAuditLog({
          action: "questions_import",
          actor: user,
          targetLabel: "Fragebank",
          details: `${result.importedQuestions} Fragen, ${result.importedCategories} Kategorien importiert (${result.skipped} \xFCbersprungen)`
        });
        sendJson(res, 200, result);
        return;
      }
      if (pathname === "/api/admin/questions" && method === "POST") {
        const body = await readJsonBody(req);
        const categoryId = sanitizeString(body.categoryId, 64);
        const points = parsePointValue(body.points);
        const prompt = sanitizeString(body.prompt, 320);
        const answer = sanitizeString(body.answer, 120);
        const acceptedAnswers = parseAcceptedAnswers(body.acceptedAnswers);
        const options = parseOptions(body.options);
        const flagCode = sanitizeFlagCode(body.flagCode);
        const imageUrl = sanitizeImageUrl(body.imageUrl);
        if (body.flagCode && !flagCode) {
          sendJson(res, 400, { error: "L\xE4ndercode muss aus genau 2 Buchstaben bestehen (z. B. de, fr, jp)." });
          return;
        }
        if (body.imageUrl && !imageUrl) {
          sendJson(res, 400, { error: "Bild-URL muss eine g\xFCltige https:// Adresse sein." });
          return;
        }
        if (!categoryId || !points || prompt.length < 4 || !answer) {
          sendJson(res, 400, {
            error: "Bitte Kategorie, Punkte (100/200/300/500), Frage und richtige Antwort ausf\xFCllen."
          });
          return;
        }
        const question = await db.createQuestion({
          categoryId,
          points,
          prompt,
          answer,
          acceptedAnswers,
          ...options ? { options } : {},
          ...flagCode ? { flagCode } : {},
          ...imageUrl ? { imageUrl } : {}
        });
        if (!question) {
          sendJson(res, 404, { error: "Kategorie wurde nicht gefunden." });
          return;
        }
        sendJson(res, 201, { question });
        return;
      }
      const adminQMatch = pathname.match(/^\/api\/admin\/questions\/([^/]+)$/);
      if (adminQMatch) {
        const id = sanitizeString(adminQMatch[1], 64);
        if (method === "PATCH") {
          const body = await readJsonBody(req);
          const updates = {};
          if (body.categoryId !== void 0) updates.categoryId = sanitizeString(body.categoryId, 64);
          if (body.points !== void 0) {
            const p = parsePointValue(body.points);
            if (!p) {
              sendJson(res, 400, { error: "Ung\xFCltige Punktzahl." });
              return;
            }
            updates.points = p;
          }
          if (body.prompt !== void 0) {
            const pr = sanitizeString(body.prompt, 320);
            if (pr.length < 4) {
              sendJson(res, 400, { error: "Frage zu kurz." });
              return;
            }
            updates.prompt = pr;
          }
          if (body.answer !== void 0) {
            const ans = sanitizeString(body.answer, 120);
            if (!ans) {
              sendJson(res, 400, { error: "Antwort darf nicht leer sein." });
              return;
            }
            updates.answer = ans;
          }
          if (body.acceptedAnswers !== void 0) {
            updates.acceptedAnswers = parseAcceptedAnswers(body.acceptedAnswers);
          }
          if (body.options !== void 0) {
            const parsedOpts = parseOptions(body.options);
            updates.options = parsedOpts ?? null;
          }
          if (body.flagCode !== void 0) {
            if (typeof body.flagCode === "string" && body.flagCode.trim()) {
              const fc = sanitizeFlagCode(body.flagCode);
              if (!fc) {
                sendJson(res, 400, { error: "L\xE4ndercode muss aus genau 2 Buchstaben bestehen (z. B. de)." });
                return;
              }
              updates.flagCode = fc;
            } else {
              updates.flagCode = null;
            }
          }
          if (body.imageUrl !== void 0) {
            if (typeof body.imageUrl === "string" && body.imageUrl.trim()) {
              const iu = sanitizeImageUrl(body.imageUrl);
              if (!iu) {
                sendJson(res, 400, { error: "Bild-URL muss eine g\xFCltige https:// Adresse sein." });
                return;
              }
              updates.imageUrl = iu;
            } else {
              updates.imageUrl = null;
            }
          }
          const question = await db.updateQuestion(id, updates);
          if (!question) {
            sendJson(res, 404, { error: "Frage nicht gefunden." });
            return;
          }
          sendJson(res, 200, { question });
          return;
        }
        if (method === "DELETE") {
          const ok = await db.deleteQuestion(id);
          if (!ok) {
            sendJson(res, 404, { error: "Frage nicht gefunden." });
            return;
          }
          sendJson(res, 200, { ok: true });
          return;
        }
      }
    }
    sendJson(res, 404, { error: "API-Route nicht gefunden." });
  } catch (err) {
    if (err instanceof RedisNotConfiguredError) {
      sendJson(res, 500, { error: err.message });
      return;
    }
    const msg = err instanceof Error ? err.message : "";
    console.error("API Error:", err);
    if (/WRONGPASS|UNAUTHORIZED|NOAUTH|Upstash|fetch failed/i.test(msg)) {
      sendJson(res, 500, {
        error: "Verbindung zu Upstash Redis fehlgeschlagen. Bitte pr\xFCfe URL und Token in Vercel."
      });
      return;
    }
    sendJson(res, 500, { error: "Interner Serverfehler." });
  }
}
export {
  handler as default
};
