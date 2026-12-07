/** The public address. Shared results link here, and link previews are built from it. */
export const SITE_HOST = "raccord-film.vercel.app";
export const SITE_URL = `https://${SITE_HOST}`;
export const CONTACT_EMAIL = "raccordgame@gmail.com";
export const feedbackHref = (subject: string) => `mailto:${CONTACT_EMAIL}?subject=${encodeURIComponent(subject)}`;
export const SOCIALS = { x: "https://x.com/raccordgame", instagram: "https://www.instagram.com/raccordgame/" };
