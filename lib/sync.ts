// Browser side of accounts: copies this device's saved ropes, matches, results and streaks to the
// signed-in account, and brings back what the player's other devices saved (see lib/sync-merge).
import { further, isGameKey, isSyncKey } from "./sync-merge";
import { markNickNew, markNickSynced, nickIsNew } from "./rank";
import { PREFIX, onSaved } from "./storage";

type Items = Record<string, unknown>;
const NICK = "nick"; // stored raw (not JSON) by lib/rank

function readAll(): Items {
  const out: Items = {};
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const full = localStorage.key(i);
      const k = full?.startsWith(PREFIX) ? full.slice(PREFIX.length) : "";
      if (!k || !isSyncKey(k)) continue;
      const raw = localStorage.getItem(full!);
      if (raw == null) continue;
      if (k === NICK) {
        if (nickIsNew()) out[k] = raw; // else the account's comes back
      } else
        try {
          const v = JSON.parse(raw);
          if (v !== null) out[k] = v;
        } catch {
          /* skip a broken value */
        }
    }
  } catch {
    /* storage blocked */
  }
  return out;
}
const rawOf = (k: string) => {
  try {
    return localStorage.getItem(PREFIX + k);
  } catch {
    return null;
  }
};
const encode = (k: string, v: unknown) => (k === NICK ? String(v) : JSON.stringify(v));
const parse = (raw: string | null): unknown => {
  try {
    return raw === null ? null : JSON.parse(raw);
  } catch {
    return null;
  }
};

async function post(items: Items, keepalive = false): Promise<Items | null> {
  const r = await fetch("/api/me", {
    method: "POST",
    keepalive, // a last save as the page closes still arrives
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ items }),
  });
  return r.ok ? ((await r.json()) as { items: Items }).items : null;
}

/** Sends everything this device has and keeps what comes back (the account's whole data, joined).
    A key that changed on this device meanwhile (a move in a game) is left alone: it goes up next.
    Returns whether anything here changed. */
export async function syncAll(): Promise<boolean> {
  const mine = readAll();
  const sent = Object.fromEntries(Object.keys(mine).map((k) => [k, rawOf(k)]));
  let back: Items | null = null;
  try {
    back = await post(mine);
  } catch {
    return false;
  }
  if (!back) return false;
  let changed = false;
  for (const [k, v] of Object.entries(back)) {
    if (!isSyncKey(k) || v === null || v === undefined) continue;
    const now = rawOf(k);
    // Changed here meanwhile: it goes up next. Unless it's a rope or match the account has further
    // along (just opened from a link here, already played on another device): then the account's wins.
    // The username: the account's, unless a new one was chosen here (it was sent, or goes up next).
    const accountsNick = k === NICK && !(k in sent) && !nickIsNew();
    if (!accountsNick && (k in sent ? now !== sent[k] : now !== null) && !(isGameKey(k) && further(k, v, parse(now)))) continue;
    const next = encode(k, v);
    if (next === now) continue;
    try {
      localStorage.setItem(PREFIX + k, next);
      changed = true;
    } catch {
      /* storage full or blocked */
    }
  }
  if (NICK in sent && rawOf(NICK) === sent[NICK]) markNickSynced();
  else if (!(NICK in back) && rawOf(NICK)) {
    // the account has no username (its data was deleted): this device's goes up again
    markNickNew();
    enqueue(NICK, rawOf(NICK));
  }
  return changed;
}

// While signed in, each save goes up a moment later (several saves in a row go together).
let queue: Items = {};
let timer: ReturnType<typeof setTimeout> | undefined;
const flush = () => {
  const items = queue;
  queue = {};
  timer = undefined;
  if (!Object.keys(items).length) return;
  post(items, true)
    .then((back) => back && NICK in items && rawOf(NICK) === items[NICK] && markNickSynced())
    .catch(() => {});
};
const enqueue = (k: string, v: unknown) => {
  queue[k] = v;
  clearTimeout(timer);
  timer = setTimeout(flush, 1500);
};

export function startSync() {
  onSaved((k, v) => {
    if (!isSyncKey(k) || v === null || v === undefined) return;
    enqueue(k, v);
  });
  addEventListener("pagehide", flush);
}

export function stopSync() {
  onSaved(null);
  removeEventListener("pagehide", flush);
  clearTimeout(timer);
  queue = {};
}

export const deleteAccountData = async () => (await fetch("/api/me", { method: "DELETE" })).ok;
