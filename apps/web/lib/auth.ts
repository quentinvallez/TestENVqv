import { db, schema } from "@viewing/db";
import { runTool, tools, type ToolContext } from "@viewing/core";
import { agencyOfUser, mayCreateLogin } from "@viewing/core/public";
import { APIError, createAuthEndpoint } from "better-auth/api";
import { betterAuth, type BetterAuthPlugin } from "better-auth";
import { setSessionCookie } from "better-auth/cookies";
import { z } from "zod";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { nextCookies } from "better-auth/next-js";
import { organization } from "better-auth/plugins";

// Vercel exposes the deployment, branch and production hostnames; trusting them
// lets login work on every preview URL without extra configuration. APP_URL (e.g.
// https://app.unbird.be) and TRUSTED_ORIGINS (comma-separated, e.g. the old
// https://testenvqv.vercel.app) keep login working on every address the app answers on.
const vercelOrigins = [process.env.VERCEL_URL, process.env.VERCEL_BRANCH_URL, process.env.VERCEL_PROJECT_PRODUCTION_URL]
  .filter(Boolean)
  .map((host) => `https://${host}`);
const configuredOrigins = [process.env.APP_URL, process.env.BETTER_AUTH_URL, ...(process.env.TRUSTED_ORIGINS ?? "").split(",")]
  .map((url) => url?.trim())
  .filter((url): url is string => Boolean(url))
  .flatMap((url) => {
    try {
      return [new URL(url).origin];
    } catch {
      return [];
    }
  });
const trustedOrigins = [...new Set([...vercelOrigins, ...configuredOrigins])];

/**
 * Starts a session for a login whose identity the server already checked ("Sign in with Microsoft":
 * the account's verified address, see `signInWithMicrosoft`). Server-only: it has no URL, so it can only
 * be called as `auth.api.signInCheckedUser` from our own route handler.
 */
const checkedSignIn = {
  id: "unbird-checked-sign-in",
  endpoints: {
    signInCheckedUser: createAuthEndpoint.serverOnly({ method: "POST", body: z.object({ userId: z.string().min(1) }) }, async (ctx) => {
      const user = await ctx.context.internalAdapter.findUserById(ctx.body.userId);
      if (!user) throw new APIError("NOT_FOUND", { message: "Login not found" });
      const session = await ctx.context.internalAdapter.createSession(user.id);
      if (!session) throw new APIError("INTERNAL_SERVER_ERROR", { message: "Could not start the session" });
      await setSessionCookie(ctx, { session, user });
      return ctx.json({ ok: true });
    }),
  },
} satisfies BetterAuthPlugin;

export const auth = betterAuth({
  database: drizzleAdapter(db, { provider: "pg", schema }),
  trustedOrigins,
  emailAndPassword: {
    enabled: true,
    minPasswordLength: 8,
    // "Forgot password": the link works for an hour and logs out every other session once used.
    resetPasswordTokenExpiresIn: 60 * 60,
    revokeSessionsOnPasswordReset: true,
    sendResetPassword: async ({ user, url }) => {
      const agencyId = await agencyOfUser(user.id);
      if (!agencyId) return console.error("Password reset for a login without an agency", user.id);
      const ctx: ToolContext = { db, agencyId, actor: { type: "system", id: null } };
      await runTool(tools.sendPasswordReset, ctx, { userId: user.id, email: user.email, name: user.name, link: url });
    },
  },
  databaseHooks: {
    user: {
      create: {
        // Nobody signs up on their own: a login is made from an agent invitation or from a
        // workspace request we approved. Both links were emailed, so the address is verified.
        before: async (user) => {
          if (!(await mayCreateLogin(user.email))) {
            throw new APIError("FORBIDDEN", { message: "Logins are created from an invitation. Ask your office for one, or request access on the sign-up page." });
          }
          return { data: { ...user, emailVerified: true } };
        },
      },
    },
  },
  session: { cookieCache: { enabled: true, maxAge: 5 * 60 } },
  plugins: [
    organization({
      // Workspaces are only created on the server, from an approved request (/join/<link>).
      allowUserToCreateOrganization: false,
      // Agents get a week to accept; inviting again replaces the old invitation (and its link).
      invitationExpiresIn: 7 * 24 * 60 * 60,
      cancelPendingInvitationsOnReInvite: true,
      // The link was emailed to that address, so holding it is the proof.
      requireEmailVerificationOnInvitation: false,
      sendInvitationEmail: async ({ id, organization, inviter }) => {
        const ctx: ToolContext = { db, agencyId: organization.id, actor: { type: "user", id: inviter.user.id } };
        try {
          await runTool(tools.sendInvitationEmail, ctx, { invitationId: id, inviterName: inviter.user.name });
        } catch (error) {
          // The office can still copy the link from the agent's page.
          console.error("Sending the invitation email failed", error);
        }
      },
      organizationHooks: {
        // The new login belongs to the agent with the same email address.
        afterAcceptInvitation: async ({ user, organization }) => {
          const ctx: ToolContext = { db, agencyId: organization.id, actor: { type: "user", id: user.id } };
          await runTool(tools.linkAgentLogin, ctx, { userId: user.id, email: user.email });
        },
        // Every new agency gets its settings row, and its creator is its first agent.
        afterCreateOrganization: async ({ organization, user }) => {
          await db.insert(schema.agencySettings).values({ agencyId: organization.id }).onConflictDoNothing();
          const [agent] = await db
            .insert(schema.agents)
            .values({ agencyId: organization.id, userId: user.id, name: user.name, email: user.email, color: "#6366f1" })
            .onConflictDoNothing()
            .returning();
          // Default working hours (Mon–Fri 09:00–18:00) so bookings work straight away.
          if (agent) {
            await db.insert(schema.availabilityRules).values(
              [1, 2, 3, 4, 5].map((weekday) => ({ agencyId: organization.id, agentId: agent.id, weekday, startMinute: 540, endMinute: 1080 })),
            );
          }
        },
      },
    }),
    checkedSignIn,
    // Last, so cookies set by the endpoints above reach the browser from route handlers.
    nextCookies(),
  ],
});
