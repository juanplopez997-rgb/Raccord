// Optional accounts: Google sign-in through Auth.js, with the session kept in a signed cookie (JWT),
// so there's no session database. The account's id is Google's stable user id ("sub"); a player's data
// is stored under it in Redis (see lib/account-server.ts). Needs AUTH_SECRET, AUTH_GOOGLE_ID and
// AUTH_GOOGLE_SECRET; without them sign-in is hidden and everything works as before.
import NextAuth from "next-auth";
import Google from "next-auth/providers/google";

export const authOn = () => !!(process.env.AUTH_GOOGLE_ID && process.env.AUTH_GOOGLE_SECRET && process.env.AUTH_SECRET);

export const { handlers, auth, signIn, signOut } = NextAuth({
  providers: [Google],
  session: { strategy: "jwt", maxAge: 60 * 60 * 24 * 365 },
  trustHost: true,
  callbacks: {
    jwt({ token, account }) {
      if (account?.providerAccountId) token.uid = `g${account.providerAccountId}`;
      return token;
    },
    session({ session, token }) {
      if (typeof token.uid === "string") session.user.id = token.uid;
      return session;
    },
  },
});

/** The signed-in player's account id, or null. Never throws (no auth configured: null). */
export async function accountId(): Promise<string | null> {
  if (!authOn()) return null;
  try {
    const s = await auth();
    const id = s?.user?.id;
    return typeof id === "string" && /^g\d{1,40}$/.test(id) ? id : null;
  } catch {
    return null;
  }
}
