"use client";
// Optional accounts: the "Sign in with Google" button, the account card in Stats, and the sync that
// runs while signed in. With accounts off on this server (no Google keys), all of it stays hidden.
import { SessionProvider, signIn, signOut, useSession } from "next-auth/react";
import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { useT } from "@/lib/i18n";
import { claimName, NameTaken, NICK_MAX, savedNick } from "@/lib/rank";
import { deleteAccountData, startSync, stopSync, syncAll } from "@/lib/sync";

type User = { name: string; email: string };
type Account = {
  /** Sign-in is available on this server. */
  on: boolean;
  user: User | null;
  /** Bumps when data from the account arrives, so lists read from storage again. */
  version: number;
};
const Ctx = createContext<Account>({ on: false, user: null, version: 0 });
export const useAccount = () => useContext(Ctx);

/** Where to come back after Google: the screen the player was on (the address alone doesn't say). */
const BACK = "dissolve:signinBack";
export const takeSigninBack = () => {
  try {
    const v = sessionStorage.getItem(BACK);
    sessionStorage.removeItem(BACK);
    return v;
  } catch {
    return null;
  }
};

export function AccountProvider({ on, children }: { on: boolean; children: ReactNode }) {
  if (!on) return <Ctx.Provider value={{ on: false, user: null, version: 0 }}>{children}</Ctx.Provider>;
  return (
    <SessionProvider refetchOnWindowFocus={false}>
      <Synced>{children}</Synced>
    </SessionProvider>
  );
}

function Synced({ children }: { children: ReactNode }) {
  const { data, status } = useSession();
  const [version, setVersion] = useState(0);
  const signedIn = status === "authenticated";
  useEffect(() => {
    if (!signedIn) return;
    // first the whole exchange (this device's data goes up, the other devices' comes down), then
    // each save as it happens
    let live = true;
    let last = 0;
    const pull = () => {
      last = Date.now();
      syncAll().then((changed) => {
        if (live && changed) setVersion((v) => v + 1);
      });
    };
    // coming back to a tab left open: bring what the other devices saved since
    const back = () => {
      if (document.visibilityState === "visible" && Date.now() - last > 20_000) pull();
    };
    pull();
    startSync();
    document.addEventListener("visibilitychange", back);
    addEventListener("focus", back);
    return () => {
      live = false;
      stopSync();
      document.removeEventListener("visibilitychange", back);
      removeEventListener("focus", back);
    };
  }, [signedIn]);
  const u = data?.user;
  const user = signedIn && u ? { name: u.name ?? u.email ?? "", email: u.email ?? "" } : null;
  return <Ctx.Provider value={{ on: true, user, version }}>{children}</Ctx.Provider>;
}

const G = (
  <svg viewBox="0 0 48 48" width="18" height="18" aria-hidden>
    <path fill="#EA4335" d="M24 9.5c3.5 0 6.6 1.2 9.1 3.6l6.8-6.8C35.8 2.4 30.3 0 24 0 14.6 0 6.6 5.4 2.6 13.3l7.9 6.1C12.4 13.7 17.7 9.5 24 9.5z" />
    <path fill="#4285F4" d="M46.5 24.5c0-1.6-.1-3.1-.4-4.5H24v9h12.7c-.6 3-2.3 5.5-4.8 7.2l7.7 6c4.5-4.2 6.9-10.3 6.9-17.7z" />
    <path fill="#FBBC05" d="M10.5 28.6c-.5-1.4-.8-3-.8-4.6s.3-3.2.8-4.6l-7.9-6.1C1 16.6 0 20.2 0 24s1 7.4 2.6 10.7l7.9-6.1z" />
    <path fill="#34A853" d="M24 48c6.5 0 11.9-2.1 15.9-5.8l-7.7-6c-2.1 1.4-4.9 2.3-8.2 2.3-6.3 0-11.6-4.2-13.5-9.9l-7.9 6.1C6.6 42.6 14.6 48 24 48z" />
  </svg>
);

/** Google's button, in its dark style. back: the screen to reopen afterwards ("stats", "create"). */
export function GoogleButton({ wide, back }: { wide?: boolean; back?: string }) {
  const { t } = useT();
  const [busy, setBusy] = useState(false);
  const go = () => {
    setBusy(true);
    try {
      if (back) sessionStorage.setItem(BACK, back);
    } catch {
      /* comes back to the address alone */
    }
    signIn("google", { redirectTo: location.pathname + location.search });
  };
  return (
    <button className={`gbtn${wide ? " wide" : ""}`} onClick={go} disabled={busy}>
      {G}
      <span>{t.signIn}</span>
    </button>
  );
}

/** A quiet invitation to sign in, shown only to signed-out players where accounts exist. */
export function Nudge({ children, back, className = "" }: { children: ReactNode; back?: string; className?: string }) {
  const { on, user } = useAccount();
  if (!on || user) return null;
  return (
    <div className={`nudge ${className}`}>
      <p>{children}</p>
      <GoogleButton back={back} />
    </div>
  );
}

const initials = (s: string) =>
  s.split(/[\s@.]+/).filter(Boolean).map((w) => w[0]).slice(0, 2).join("").toUpperCase() || "?";

/** Top of Stats: sign in, or who you are with sign out and delete. */
export function AccountCard() {
  const { t } = useT();
  const { on, user } = useAccount();
  if (!on) return null;
  if (!user)
    return (
      <div className="sec acct">
        <div className="h">{t.account}</div>
        <p className="lead">{t.accountLead}</p>
        <GoogleButton wide back="stats" />
        <p className="fine">{t.accountFine} <a href="/privacy">{t.privacy}</a></p>
      </div>
    );
  return <SignedIn user={user} />;
}

function SignedIn({ user }: { user: User }) {
  const { t } = useT();
  useAccount(); // reads the username again when the account's data arrives
  const [editing, setEditing] = useState(false);
  const [, setSaved] = useState(0);
  const nick = savedNick();
  return (
    <div className="sec acct">
      <div className="who">
        <span className="ini" aria-hidden>{initials(nick || user.name)}</span>
        <span className="tx">
          <b>{nick || t.noUsername}</b>
          <small>{user.email ? `${user.email} · ` : ""}{t.synced}</small>
        </span>
        <button className="more" onClick={() => signOut({ redirect: false })}>{t.signOut}</button>
      </div>
      {editing || !nick ? (
        <NameForm
          start={nick}
          label={nick ? t.usernameLabel : t.pickTitle}
          onDone={() => {
            setEditing(false);
            setSaved((n) => n + 1);
          }}
          onCancel={nick ? () => setEditing(false) : undefined}
        />
      ) : (
        <button className="more rename" onClick={() => setEditing(true)}>{t.changeName}</button>
      )}
    </div>
  );
}

/** Picking a username: what others see in the rankings (it's also the ranking nickname). */
function NameForm({ start = "", label, onDone, onCancel }: { start?: string; label: string; onDone: () => void; onCancel?: () => void }) {
  const { t } = useT();
  const [name, setName] = useState(start);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<"" | "taken" | "failed">("");
  const clean = name.replace(/\s+/g, " ").trim();
  return (
    <form
      className="nick uname"
      onSubmit={async (e) => {
        e.preventDefault();
        if (!clean || busy) return;
        setBusy(true);
        setErr("");
        try {
          await claimName(clean); // usernames are unique: the server keeps it for this account
          onDone();
        } catch (x) {
          setErr(x instanceof NameTaken ? "taken" : "failed");
        }
        setBusy(false);
      }}
    >
      <label htmlFor="uname">{label}</label>
      <div>
        <input id="uname" value={name} maxLength={NICK_MAX} onChange={(e) => { setName(e.target.value); setErr(""); }} placeholder={t.nickHint} autoComplete="nickname" autoCapitalize="none" spellCheck={false} />
        <button className="btn" disabled={!clean || clean === start || busy || err === "taken"}>{t.saveName}</button>
      </div>
      {err && <p className="taken">{err === "taken" ? t.nameTaken : t.nameError}</p>}
      <p className="hint">{t.pickLead}</p>
      {onCancel && <button type="button" className="more" onClick={onCancel}>{t.cancel}</button>}
    </form>
  );
}

/** At the bottom of Stats, signed in: delete the account (and the privacy page). */
export function AccountFooter() {
  const { t } = useT();
  const { on, user } = useAccount();
  const [err, setErr] = useState(false);
  if (!on || !user) return null;
  const remove = async () => {
    if (!confirm(t.deleteConfirm)) return;
    setErr(false);
    if (await deleteAccountData().catch(() => false)) signOut({ redirect: false });
    else setErr(true);
  };
  return (
    <p className="note fbl">
      <a href="/privacy">{t.privacy}</a> · <button className="lnk" onClick={remove}>{t.deleteAccount}</button>
      {err && <><br />{t.deleteError}</>}
    </p>
  );
}
