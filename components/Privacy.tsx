"use client";
// What Raccord keeps, in plain words (Google's sign-in setup asks for this page).
import { LangProvider, LangToggle, useT } from "@/lib/i18n";
import { CONTACT_EMAIL } from "@/lib/site";

export default function Privacy() {
  return (
    <LangProvider>
      <Page />
    </LangProvider>
  );
}

function Page() {
  const { t } = useT();
  return (
    <main>
      <div className="top">
        <div className="bar">
          <a className="ib" href="/" aria-label={t.back}>
            <svg viewBox="0 0 24 24"><path d="M15 5l-7 7 7 7" /></svg>
          </a>
          <h1>{t.privacy}</h1>
          <LangToggle />
        </div>
      </div>
      <div className="sec privacy">
        {t.privacyBody.map((p) => <p key={p}>{p}</p>)}
        <p><a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a></p>
      </div>
    </main>
  );
}
