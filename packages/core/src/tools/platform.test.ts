import { and, db, eq, newId, schema } from "@viewing/db";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { tools } from "../registry";
import { ReadOnlyError, runTool, type ToolContext } from "../tool";
import { clientContext, PlatformError } from "./platform";

describe.skipIf(!process.env.DATABASE_URL)("client back office", () => {
  const platformId = newId("org");
  const clientId = newId("org");
  const adminId = newId("usr");
  const agentUserId = newId("usr");
  const admin: ToolContext = { db, agencyId: platformId, actor: { type: "user", id: adminId } };

  beforeAll(async () => {
    vi.stubEnv("PLATFORM_AGENCY_ID", platformId);
    vi.stubEnv("GOOGLE_CLIENT_ID", "");
    vi.stubEnv("MICROSOFT_CLIENT_ID", "");
    const now = new Date();
    await db.insert(schema.organization).values([
      { id: platformId, name: "Unbird", slug: platformId, createdAt: now },
      { id: clientId, name: "Immo Peeters", slug: clientId, createdAt: new Date(now.getTime() - 40 * 86_400_000) },
    ]);
    await db.insert(schema.user).values([
      { id: adminId, name: "Quentin", email: `${adminId}@unbird.io`, emailVerified: true, createdAt: now, updatedAt: now },
      { id: agentUserId, name: "Lotte", email: `${agentUserId}@peeters.be`, emailVerified: true, createdAt: now, updatedAt: now },
    ]);
    await db.insert(schema.member).values([
      { id: newId("mem"), organizationId: platformId, userId: adminId, role: "owner", createdAt: now },
      { id: newId("mem"), organizationId: platformId, userId: agentUserId, role: "member", createdAt: now },
    ]);
    await runTool(tools.seedDemoData, { db, agencyId: clientId, actor: { type: "system", id: null } }, {});
  });
  afterAll(async () => {
    await db.delete(schema.organization).where(eq(schema.organization.id, platformId));
    await db.delete(schema.organization).where(eq(schema.organization.id, clientId));
    await db.delete(schema.user).where(eq(schema.user.id, adminId));
    await db.delete(schema.user).where(eq(schema.user.id, agentUserId));
    vi.unstubAllEnvs();
  });

  it("is only for the platform agency's admins", async () => {
    await expect(runTool(tools.listClients, { ...admin, actor: { type: "user", id: agentUserId } }, {})).rejects.toThrow(PlatformError);
    await expect(runTool(tools.listClients, { ...admin, agencyId: clientId }, {})).rejects.toThrow(PlatformError);
    await expect(clientContext({ ...admin, actor: { type: "user", id: agentUserId } }, clientId, "test")).rejects.toThrow(PlatformError);
  });

  it("lists every client with the agents to bill this month", async () => {
    const { clients, totals } = await runTool(tools.listClients, admin, {});
    const client = clients.find((c) => c.id === clientId)!;
    const month = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Brussels", year: "numeric", month: "2-digit" }).format(new Date());
    const viewings = await db.select().from(schema.appointments).where(and(eq(schema.appointments.agencyId, clientId), eq(schema.appointments.type, "viewing")));
    const billed = new Set(
      viewings
        .filter((a) => a.status !== "cancelled" && new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Brussels", year: "numeric", month: "2-digit" }).format(a.startsAt) === month)
        .map((a) => a.agentId),
    );
    expect(client.activeViewingAgents).toBe(billed.size);
    expect(client.amount).toBe(billed.size * 49);
    expect(client.status).toBe("trial");
    expect(client.flags).toContain("trial_over");
    expect(clients.find((c) => c.id === platformId)?.isPlatform).toBe(true);
    // Trial clients aren't billed yet.
    expect(totals.amount).toBeGreaterThanOrEqual(0);
  });

  it("keeps status, notes, release group and per-office features, and logs it", async () => {
    await runTool(tools.updateClient, admin, { agencyId: clientId, status: "pilot", notes: "Pilot tot eind januari", releaseGroup: "early" });
    const client = await runTool(tools.getClient, admin, { agencyId: clientId });
    expect(client).toMatchObject({ status: "pilot", notes: "Pilot tot eind januari", releaseGroup: "early" });
    expect(client.agents.length).toBeGreaterThan(0);
    const logged = await db.select().from(schema.events).where(and(eq(schema.events.agencyId, platformId), eq(schema.events.type, "platform.client_updated")));
    expect(logged.at(-1)?.data).toMatchObject({ status: "pilot", releaseGroup: "early", notesChanged: true });
    await expect(runTool(tools.updateClient, admin, { agencyId: clientId, features: { nope: true } })).rejects.toThrow(/Unknown feature/);
  });

  it("changes a client's own settings in its context and logs it on both sides", async () => {
    const ctx = await clientContext(admin, clientId, "widget");
    await runTool(tools.updateWidgetSettings, ctx, { size: "large" });
    const [settings] = await db.select().from(schema.agencySettings).where(eq(schema.agencySettings.agencyId, clientId));
    expect(settings?.widget.size).toBe("large");
    const ours = await db.select().from(schema.events).where(and(eq(schema.events.agencyId, platformId), eq(schema.events.type, "platform.client_changed")));
    expect(ours.at(-1)?.data).toMatchObject({ action: "widget", agency: "Immo Peeters" });
    const theirs = await db.select().from(schema.events).where(and(eq(schema.events.agencyId, clientId), eq(schema.events.type, "settings.widget_updated")));
    expect(theirs.at(-1)?.actorId).toBe(adminId);
  });

  it("stores the import profile on the client's own site only", async () => {
    await db.update(schema.agencySettings).set({ websiteUrl: "https://www.immo-peeters.be/" }).where(eq(schema.agencySettings.agencyId, clientId));
    const ctx = await clientContext(admin, clientId, "import profile");
    await expect(runTool(tools.updateImportProfile, ctx, { overviews: ["https://elders.be/kopen"] })).rejects.toThrow(/own website/);
    const profile = await runTool(tools.updateImportProfile, ctx, { overviews: ["immo-peeters.be/huren"], skip: ["/verkocht"], browser: true });
    expect(profile).toEqual({ overviews: ["https://immo-peeters.be/huren"], skip: ["/verkocht"], browser: true });
  });

  it("refuses every change while looking along, but reads", async () => {
    await runTool(tools.lookAlong, admin, { agencyId: clientId });
    const looking: ToolContext = { db, agencyId: clientId, actor: { type: "user", id: adminId }, readOnly: true };
    await expect(runTool(tools.updateWidgetSettings, looking, { size: "small" })).rejects.toThrow(ReadOnlyError);
    expect((await runTool(tools.getWidgetSettings, looking, {})).size).toBe("large");
    const theirs = await db.select().from(schema.events).where(and(eq(schema.events.agencyId, clientId), eq(schema.events.type, "platform.look_along_started")));
    expect(theirs).toHaveLength(1);
  });
});
