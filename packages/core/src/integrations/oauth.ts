import { eq, schema } from "@viewing/db";
import { decrypt, encrypt } from "../crypto";
import { recordEvent } from "../events";
import type { ToolContext } from "../tool";

/*
 * One OAuth app at Google and one at Microsoft (docs/setup-calendars.md) give
 * agents a single "Connect" button for both their calendar and their mailbox.
 * We send from the mailbox. Outlook also lets us read it (Mail.Read), but we
 * only ever open lead emails from the portals and the agency's own website
 * (channels/mailbox-leads.ts); client replies go to the agent's own mailbox.
 * Gmail stays send-only: reading it is a restricted scope (security audit),
 * so Gmail agents forward lead emails with a filter instead.
 */

export type OAuthProvider = "google" | "microsoft";
type Connection = typeof schema.calendarConnections.$inferSelect;

export type Credentials = { accessToken: string; refreshToken?: string; expiresAt: number };

const config = {
  google: {
    authorize: "https://accounts.google.com/o/oauth2/v2/auth",
    token: "https://oauth2.googleapis.com/token",
    clientId: () => process.env.GOOGLE_CLIENT_ID,
    clientSecret: () => process.env.GOOGLE_CLIENT_SECRET,
    scopes: {
      base: ["openid", "email"],
      calendar: ["https://www.googleapis.com/auth/calendar.events", "https://www.googleapis.com/auth/calendar.freebusy"],
      mail: ["https://www.googleapis.com/auth/gmail.send"],
      // Gmail's forwarding settings need a restricted scope (security audit), so Gmail users set the filter themselves.
      rules: [] as string[],
      leads: [] as string[],
    },
  },
  microsoft: {
    authorize: "https://login.microsoftonline.com/common/oauth2/v2.0/authorize",
    token: "https://login.microsoftonline.com/common/oauth2/v2.0/token",
    clientId: () => process.env.MICROSOFT_CLIENT_ID,
    clientSecret: () => process.env.MICROSOFT_CLIENT_SECRET,
    scopes: {
      base: ["openid", "email", "offline_access", "User.Read"],
      calendar: ["Calendars.ReadWrite"],
      mail: ["Mail.Send"],
      // Only to create the inbox rule that forwards portal leads to the agency's inbox address. Gives no access to messages.
      rules: ["MailboxSettings.ReadWrite"],
      // To pick up portal lead emails as they arrive. Microsoft has no narrower scope; we only open emails from the portals and the agency's website.
      leads: ["Mail.Read"],
    },
  },
} as const;

export function oauthConfigured(provider: OAuthProvider) {
  return Boolean(config[provider].clientId() && config[provider].clientSecret() && process.env.CALENDAR_TOKEN_KEY);
}

/**
 * `signInOnly`: "Sign in with Microsoft" without Outlook access (openid, email, profile, User.Read), which
 * people can approve themselves when their organisation needs an IT admin for the rest.
 */
export function authorizeUrl(provider: OAuthProvider, options: { redirectUri: string; state: string; loginHint?: string; signInOnly?: boolean }) {
  const c = config[provider];
  const url = new URL(c.authorize);
  const scopes = options.signInOnly
    ? ["openid", "email", "profile", "User.Read"]
    : [...c.scopes.base, ...c.scopes.calendar, ...c.scopes.mail, ...c.scopes.rules, ...c.scopes.leads];
  url.search = new URLSearchParams({
    client_id: c.clientId() ?? "",
    redirect_uri: options.redirectUri,
    response_type: "code",
    scope: scopes.join(" "),
    state: options.state,
    ...(provider === "google" ? { access_type: "offline", prompt: "consent", include_granted_scopes: "true" } : { response_mode: "query", prompt: "select_account" }),
    ...(options.loginHint && { login_hint: options.loginHint }),
  }).toString();
  return url.toString();
}

/**
 * Microsoft 365 organisations that only let an admin approve apps: the admin
 * opens this link once and approves for the whole company. Personal accounts
 * never need it. Comes back to the callback with admin_consent=True.
 */
export function adminConsentUrl(options: { redirectUri: string }) {
  const c = config.microsoft;
  const url = new URL("https://login.microsoftonline.com/organizations/v2.0/adminconsent");
  const scopes = [...c.scopes.calendar, ...c.scopes.mail, ...c.scopes.rules, ...c.scopes.leads, "User.Read"].map((s) => `https://graph.microsoft.com/${s}`);
  url.search = new URLSearchParams({ client_id: c.clientId() ?? "", scope: scopes.join(" "), redirect_uri: options.redirectUri, state: "admin_consent" }).toString();
  return url.toString();
}

/** Microsoft's answer when the organisation requires an admin to approve the app first. */
export function needsAdminConsent(error: string | null, description: string | null) {
  return error === "consent_required" || /AADSTS(90094|90095|65001)/.test(description ?? "");
}

type TokenResponse = { access_token: string; refresh_token?: string; expires_in: number; scope?: string; id_token?: string; error?: string; error_description?: string };

async function tokenRequest(provider: OAuthProvider, params: Record<string, string>): Promise<TokenResponse> {
  const c = config[provider];
  const response = await fetch(c.token, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ client_id: c.clientId() ?? "", client_secret: c.clientSecret() ?? "", ...params }),
  });
  const body = (await response.json()) as TokenResponse;
  if (!response.ok || body.error) throw new OAuthError(body.error ?? `http_${response.status}`, body.error_description);
  return body;
}

export class OAuthError extends Error {
  constructor(
    readonly code: string,
    description?: string,
  ) {
    super(description ? `${code}: ${description}` : code);
  }
}

/** The email in an ID token. It comes straight from the provider's token endpoint over TLS, so it is not re-verified. */
export function emailFromIdToken(idToken: string | undefined): string | null {
  const payload = idToken?.split(".")[1];
  if (!payload) return null;
  try {
    const claims = JSON.parse(Buffer.from(payload, "base64url").toString("utf8")) as { email?: string; preferred_username?: string };
    return (claims.email ?? claims.preferred_username ?? null)?.toLowerCase() ?? null;
  } catch {
    return null;
  }
}

/** Which of our capabilities the granted scopes cover. */
export type Capability = "calendar" | "mail" | "rules" | "leads";

export function grantedCapabilities(provider: OAuthProvider, scope: string | undefined): Capability[] {
  const granted = new Set((scope ?? "").split(" ").map((s) => s.toLowerCase()));
  const c = config[provider].scopes;
  // Microsoft returns scopes with the Graph prefix, e.g. https://graph.microsoft.com/Mail.Send.
  const has = (s: string) => granted.has(s.toLowerCase()) || granted.has(`https://graph.microsoft.com/${s}`.toLowerCase());
  const result: Capability[] = [];
  if (c.calendar.every(has)) result.push("calendar");
  if (c.mail.every(has)) result.push("mail");
  if (c.rules.length && c.rules.every(has)) result.push("rules");
  if (c.leads.length && c.leads.every(has)) result.push("leads");
  return result;
}

export async function exchangeCode(provider: OAuthProvider, code: string, redirectUri: string) {
  const token = await tokenRequest(provider, { grant_type: "authorization_code", code, redirect_uri: redirectUri });
  const credentials: Credentials = { accessToken: token.access_token, refreshToken: token.refresh_token, expiresAt: Date.now() + token.expires_in * 1000 };
  let email = emailFromIdToken(token.id_token);
  if (!email && provider === "microsoft") {
    const me = (await (await fetch("https://graph.microsoft.com/v1.0/me", { headers: { authorization: `Bearer ${token.access_token}` } })).json()) as { mail?: string; userPrincipalName?: string };
    email = (me.mail ?? me.userPrincipalName ?? null)?.toLowerCase() ?? null;
  }
  return { credentials, email, capabilities: grantedCapabilities(provider, token.scope) };
}

/**
 * The addresses a Microsoft account may sign in to a login with. Only the user principal name counts: its domain
 * is verified by the account's organisation (for a personal account it is the account's own address). The `mail`
 * attribute can be set to any address by an organisation's admin, so it only counts when it is on the same domain.
 * Guests (`#EXT#`) never count. Pure, tested.
 */
export function signInAddresses(me: { userPrincipalName?: string | null; mail?: string | null }): string[] {
  const upn = me.userPrincipalName?.trim().toLowerCase() ?? "";
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(upn) || upn.includes("#ext#")) return [];
  const domain = upn.split("@")[1];
  const mail = me.mail?.trim().toLowerCase() ?? "";
  return mail && mail !== upn && mail.split("@")[1] === domain ? [upn, mail] : [upn];
}

/** Who signed in with Microsoft, from Graph (see `signInAddresses`). */
export async function microsoftSignInAddresses(accessToken: string) {
  const response = await fetch("https://graph.microsoft.com/v1.0/me?$select=userPrincipalName,mail", { headers: { authorization: `Bearer ${accessToken}` } });
  if (!response.ok) throw new OAuthError(`graph_${response.status}`);
  return signInAddresses((await response.json()) as { userPrincipalName?: string; mail?: string });
}

export function sealCredentials(credentials: Credentials) {
  return encrypt(JSON.stringify(credentials));
}

/**
 * A valid access token for the connection, refreshed and saved when it is about
 * to expire. A refused refresh marks the connection expired so the agent sees
 * "Reconnect" instead of bookings silently ignoring their calendar.
 */
export async function accessToken(ctx: ToolContext, connection: Connection): Promise<string> {
  const credentials = JSON.parse(decrypt(connection.credentials)) as Credentials;
  if (credentials.expiresAt - 60_000 > Date.now()) return credentials.accessToken;
  if (!credentials.refreshToken) throw new OAuthError("no_refresh_token");
  try {
    const token = await tokenRequest(connection.provider, { grant_type: "refresh_token", refresh_token: credentials.refreshToken });
    const next: Credentials = {
      accessToken: token.access_token,
      // Microsoft rotates refresh tokens; Google keeps the old one.
      refreshToken: token.refresh_token ?? credentials.refreshToken,
      expiresAt: Date.now() + token.expires_in * 1000,
    };
    await ctx.db.update(schema.calendarConnections).set({ credentials: sealCredentials(next) }).where(eq(schema.calendarConnections.id, connection.id));
    return next.accessToken;
  } catch (error) {
    if (error instanceof OAuthError && (error.code === "invalid_grant" || error.code === "unauthorized_client")) {
      await ctx.db.update(schema.calendarConnections).set({ status: "expired" }).where(eq(schema.calendarConnections.id, connection.id));
      await recordEvent(
        { ...ctx, actor: { type: "system", id: null } },
        {
          type: "calendar.expired",
          ...(connection.agentId ? { subjectType: "agent" as const, subjectId: connection.agentId } : { subjectType: "agency" as const, subjectId: connection.agencyId }),
          data: { provider: connection.provider, connectionId: connection.id },
        },
      );
    }
    throw error;
  }
}

/** fetch with the connection's bearer token; throws with the provider's message on an error status. */
export async function authorizedFetch(ctx: ToolContext, connection: Connection, url: string, init: RequestInit = {}) {
  const token = await accessToken(ctx, connection);
  const response = await fetch(url, { ...init, headers: { ...init.headers, authorization: `Bearer ${token}`, ...(init.body && { "content-type": "application/json" }) } });
  if (!response.ok) throw new Error(`${connection.provider} ${init.method ?? "GET"} ${new URL(url).pathname} failed: ${response.status} ${(await response.text()).slice(0, 300)}`);
  return response;
}
