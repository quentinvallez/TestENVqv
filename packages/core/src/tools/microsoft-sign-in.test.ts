import { and, db, eq, newId, schema } from "@viewing/db";
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { authorizeUrl, sealCredentials, signInAddresses } from "../integrations/oauth";
import { signInWithMicrosoft } from "../public";

describe("Sign in with Microsoft: which address counts", () => {
  it("trusts the user principal name, and mail only on the same (verified) domain", () => {
    expect(signInAddresses({ userPrincipalName: "Jan@Agency.be", mail: "jan.peeters@agency.be" })).toEqual(["jan@agency.be", "jan.peeters@agency.be"]);
    // An organisation's admin can type any address in `mail`: never someone else's domain.
    expect(signInAddresses({ userPrincipalName: "jan@evil.onmicrosoft.com", mail: "quentin@agency.be" })).toEqual(["jan@evil.onmicrosoft.com"]);
    // Guests in another organisation, and accounts without an address, never sign in.
    expect(signInAddresses({ userPrincipalName: "quentin_agency.be#EXT#@evil.onmicrosoft.com", mail: "quentin@agency.be" })).toEqual([]);
    expect(signInAddresses({ userPrincipalName: null, mail: "quentin@agency.be" })).toEqual([]);
    // Personal accounts: the principal name is the account's own address.
    expect(signInAddresses({ userPrincipalName: "someone@live.be", mail: null })).toEqual(["someone@live.be"]);
  });

  it("asks for Outlook access with the sign-in, or only for the sign-in", () => {
    vi.stubEnv("MICROSOFT_CLIENT_ID", "client");
    const full = new URL(authorizeUrl("microsoft", { redirectUri: "https://x/cb", state: "s" })).searchParams.get("scope")!.split(" ");
    expect(full).toEqual(expect.arrayContaining(["openid", "email", "Calendars.ReadWrite", "Mail.Send", "Mail.Read", "offline_access"]));
    const basic = new URL(authorizeUrl("microsoft", { redirectUri: "https://x/cb", state: "s", signInOnly: true })).searchParams.get("scope")!.split(" ");
    expect(basic).toEqual(["openid", "email", "profile", "User.Read"]);
    vi.unstubAllEnvs();
  });
});

/** The whole sign-in against recorded-shape Microsoft responses: finds the login, never makes one, connects Outlook. */
describe.skipIf(!process.env.DATABASE_URL)("Sign in with Microsoft", () => {
  const agencyId = newId("org");
  const userId = newId("user");
  let agentId: string;
  let me: { userPrincipalName: string; mail: string | null } = { userPrincipalName: "an@signin-test.be", mail: null };
  const scope = "Calendars.ReadWrite Mail.Send MailboxSettings.ReadWrite Mail.Read User.Read openid email";
  const calls: { url: string; method: string }[] = [];

  function microsoft(url: string, init: RequestInit = {}) {
    calls.push({ url, method: init.method ?? "GET" });
    const json = (data: unknown, status = 200) => new Response(JSON.stringify(data), { status, headers: { "content-type": "application/json" } });
    if (url.endsWith("/oauth2/v2.0/token")) return json({ access_token: "access-1", refresh_token: "refresh-1", expires_in: 3600, scope });
    if (url.includes("/v1.0/me?")) return json(me);
    if (url.endsWith("/v1.0/subscriptions") && init.method === "POST") return json({ id: "sub-1", expirationDateTime: JSON.parse(String(init.body)).expirationDateTime }, 201);
    if (/\/me\/mailFolders\/(sentitems|drafts|outbox)\?/.test(url)) return json({ id: "folder" });
    if (url.endsWith("/mailFolders/inbox/messageRules")) return json({ value: [] });
    return json({ error: "unexpected" }, 500);
  }

  beforeAll(async () => {
    await db.insert(schema.organization).values({ id: agencyId, name: "Sign-in test", slug: agencyId, createdAt: new Date() });
    await db.insert(schema.user).values({ id: userId, name: "An", email: "An@Signin-Test.be", emailVerified: true });
    await db.insert(schema.member).values({ id: newId("mem"), organizationId: agencyId, userId, role: "member", createdAt: new Date() });
    const [agent] = await db.insert(schema.agents).values({ agencyId, userId, name: "An", email: "an@signin-test.be" }).returning();
    agentId = agent!.id;
  });
  afterAll(async () => {
    await db.delete(schema.organization).where(eq(schema.organization.id, agencyId));
    await db.delete(schema.user).where(eq(schema.user.id, userId));
  });
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  function stub() {
    vi.stubEnv("MICROSOFT_CLIENT_ID", "client");
    vi.stubEnv("MICROSOFT_CLIENT_SECRET", "secret");
    vi.stubEnv("CALENDAR_TOKEN_KEY", "k".repeat(40));
    vi.stubEnv("APP_URL", "https://testenvqv.vercel.app");
    vi.stubGlobal("fetch", vi.fn(microsoft));
  }
  const input = { code: "abc", redirectUri: "https://testenvqv.vercel.app/api/calendar/microsoft/callback" };
  const connections = () => db.select().from(schema.calendarConnections).where(eq(schema.calendarConnections.agentId, agentId));

  it("never makes a login for an unknown account", async () => {
    stub();
    me = { userPrincipalName: "stranger@elsewhere.be", mail: null };
    expect(await signInWithMicrosoft({ ...input, connect: true })).toEqual({ status: "no_login", email: "stranger@elsewhere.be" });
    // Not even when the organisation's admin set the login's address as the account's mail.
    me = { userPrincipalName: "x@evil.onmicrosoft.com", mail: "an@signin-test.be" };
    expect(await signInWithMicrosoft({ ...input, connect: true })).toMatchObject({ status: "no_login" });
    expect(await connections()).toHaveLength(0);
  });

  it("signs in without Outlook when asked", async () => {
    stub();
    me = { userPrincipalName: "AN@signin-test.be", mail: null };
    expect(await signInWithMicrosoft({ ...input, connect: false })).toEqual({ status: "ok", userId, outlook: { agentId: null, result: "skipped" } });
    expect(await connections()).toHaveLength(0);
  });

  it("connects the agent's Outlook and starts reading lead emails in the same step", async () => {
    stub();
    const result = await signInWithMicrosoft({ ...input, connect: true });
    expect(result).toEqual({ status: "ok", userId, outlook: { agentId, result: "connected" } });
    const [row] = await connections();
    expect(row).toMatchObject({ provider: "microsoft", accountEmail: "an@signin-test.be", status: "active", scopes: ["calendar", "mail", "rules", "leads"] });
    expect(row!.credentials).not.toContain("access-1");
    expect(row!.syncState).toHaveProperty("leadReading");
    const [event] = await db.select().from(schema.events).where(and(eq(schema.events.agencyId, agencyId), eq(schema.events.type, "calendar.connected")));
    expect(event!.data).toMatchObject({ via: "microsoft_sign_in" });
  });

  it("only refreshes the tokens on the next sign-in, keeping lead reading", async () => {
    stub();
    const subscriptions = calls.filter((c) => c.url.endsWith("/subscriptions")).length;
    expect(await signInWithMicrosoft({ ...input, connect: true })).toMatchObject({ outlook: { result: "refreshed" } });
    const [row] = await connections();
    expect(row!.syncState).toHaveProperty("leadReading");
    expect(calls.filter((c) => c.url.endsWith("/subscriptions")).length).toBe(subscriptions);
  });

  it("leaves another connected mailbox alone", async () => {
    stub();
    await db.delete(schema.calendarConnections).where(eq(schema.calendarConnections.agentId, agentId));
    await db.insert(schema.calendarConnections).values({
      agencyId,
      agentId,
      provider: "google",
      accountEmail: "an@gmail.com",
      credentials: sealCredentials({ accessToken: "g", refreshToken: "g", expiresAt: Date.now() + 3600_000 }),
      scopes: ["calendar", "mail"],
    });
    expect(await signInWithMicrosoft({ ...input, connect: true })).toEqual({ status: "ok", userId, outlook: { agentId, result: "skipped" } });
    expect((await connections()).map((c) => c.provider)).toEqual(["google"]);
  });
});
