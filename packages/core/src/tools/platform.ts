import { and, desc, eq, gt, gte, inArray, lt, schema, sql } from "@viewing/db";
import type { AccountStatus, ReleaseGroup } from "@viewing/db/schema";
import { z } from "zod";
import { recordEvent } from "../events";
import { featureList, featureOn } from "../features";
import { oauthConfigured } from "../integrations/oauth";
import { clientFlags, monthlyAmount, shortOverviews, trialEndsAt } from "../planner/client-health";
import { zonedDay, zonedTime } from "../time";
import { defineTool, type ToolContext } from "../tool";
import { platformAgencyId } from "./signups";
import { agentLogins } from "./team";

/*
 * The client back office (/platform): the Unbird team's view of every client agency. These tools are the one
 * place that reads across agencies, so each one first checks that it runs for an owner or admin of the platform
 * agency (PLATFORM_AGENCY_ID). Changes to one client run the ordinary tools in that client's context
 * (`clientContext`), so they are scoped and logged like the agency's own, and are also logged here.
 */

const { agencyAccounts, agencySettings, agents, appointments, calendarConnections, events, leads, member, messages, organization, user } = schema;

const DAY = 86_400_000;

export class PlatformError extends Error {}

/** Whether a login is an owner or admin of the platform agency (the Unbird team). */
export async function isPlatformAdmin(db: ToolContext["db"], userId: string | null | undefined): Promise<boolean> {
  const platform = platformAgencyId();
  if (!platform || !userId) return false;
  const [row] = await db
    .select({ role: member.role })
    .from(member)
    .where(and(eq(member.organizationId, platform), eq(member.userId, userId), inArray(member.role, ["owner", "admin"])));
  return Boolean(row);
}

async function assertPlatform(ctx: ToolContext) {
  if (ctx.agencyId !== platformAgencyId() || ctx.actor.type !== "user" || !(await isPlatformAdmin(ctx.db, ctx.actor.id))) {
    throw new PlatformError("Only the Unbird team can do this.");
  }
}

async function assertClient(ctx: ToolContext, agencyId: string) {
  const [row] = await ctx.db.select({ id: organization.id, name: organization.name }).from(organization).where(eq(organization.id, agencyId));
  if (!row) throw new PlatformError("This client doesn't exist.");
  return row;
}

/**
 * The context to run an agency's own tools in for the Unbird team: checked, and logged in the platform agency
 * (`action` says what for). The tools themselves log in the client's agency, with the team member as actor.
 */
export async function clientContext(ctx: ToolContext, agencyId: string, action: string): Promise<ToolContext> {
  await assertPlatform(ctx);
  const client = await assertClient(ctx, agencyId);
  await recordEvent(ctx, { type: "platform.client_changed", subjectType: "agency", subjectId: agencyId, data: { action, agency: client.name } });
  return { db: ctx.db, agencyId, actor: ctx.actor };
}

/** Start of the current month in Brussels. */
function monthStart(now: Date) {
  const { year, month } = zonedDay(now);
  return zonedTime({ year, month, day: 1 });
}

const countBy = (rows: { agencyId: string; count: number }[]) => new Map(rows.map((r) => [r.agencyId, r.count]));

/** Agencies' figures, by agency (all agencies, or the ones given). */
async function figures(ctx: ToolContext, ids: string[] | null, now: Date) {
  const since7 = new Date(now.getTime() - 7 * DAY);
  const month = monthStart(now);
  const nextMonth = zonedTime({ ...zonedDay(month, 32), day: 1 });
  const scope = <T extends { agencyId: unknown }>(column: T["agencyId"]) => (ids ? inArray(column as never, ids) : undefined);
  const canConnect = oauthConfigured("google") || oauthConfigured("microsoft");

  const [viewingAgents, viewings7d, requests7d, failed7d, activeAgents, logins, withoutMailbox] = await Promise.all([
    // Agents with at least one viewing this month (Brussels), cancelled ones left out: what the client pays for.
    ctx.db
      .select({ agencyId: appointments.agencyId, count: sql<number>`count(distinct ${appointments.agentId})::int` })
      .from(appointments)
      .where(and(scope(appointments.agencyId), eq(appointments.type, "viewing"), sql`${appointments.status} <> 'cancelled'`, gte(appointments.startsAt, month), lt(appointments.startsAt, nextMonth)))
      .groupBy(appointments.agencyId),
    ctx.db
      .select({ agencyId: appointments.agencyId, count: sql<number>`count(*)::int` })
      .from(appointments)
      .where(and(scope(appointments.agencyId), eq(appointments.type, "viewing"), gt(appointments.createdAt, since7)))
      .groupBy(appointments.agencyId),
    ctx.db
      .select({ agencyId: leads.agencyId, count: sql<number>`count(*)::int` })
      .from(leads)
      .where(and(scope(leads.agencyId), gt(leads.createdAt, since7)))
      .groupBy(leads.agencyId),
    ctx.db
      .select({ agencyId: messages.agencyId, count: sql<number>`count(*)::int` })
      .from(messages)
      .where(and(scope(messages.agencyId), eq(messages.direction, "outbound"), eq(messages.delivery, "failed"), gt(messages.sentAt, since7)))
      .groupBy(messages.agencyId),
    ctx.db
      .select({ agencyId: agents.agencyId, count: sql<number>`count(*)::int` })
      .from(agents)
      .where(and(scope(agents.agencyId), eq(agents.active, true)))
      .groupBy(agents.agencyId),
    ctx.db
      .select({ agencyId: member.organizationId, count: sql<number>`count(*)::int` })
      .from(member)
      .where(ids ? inArray(member.organizationId, ids) : undefined)
      .groupBy(member.organizationId),
    canConnect
      ? ctx.db
          .select({ agencyId: agents.agencyId, count: sql<number>`count(*)::int` })
          .from(agents)
          .where(
            and(
              scope(agents.agencyId),
              eq(agents.active, true),
              sql`not exists (select 1 from ${calendarConnections} c where c.agent_id = ${agents.id} and c.status = 'active' and c.scopes ? 'mail')`,
            ),
          )
          .groupBy(agents.agencyId)
      : Promise.resolve([]),
  ]);
  return {
    viewingAgents: countBy(viewingAgents),
    viewings7d: countBy(viewings7d),
    requests7d: countBy(requests7d),
    failed7d: countBy(failed7d),
    activeAgents: countBy(activeAgents),
    logins: countBy(logins.map((r) => ({ agencyId: r.agencyId, count: r.count }))),
    withoutMailbox: countBy(withoutMailbox),
  };
}

async function clientRows(ctx: ToolContext, ids: string[] | null, now: Date) {
  const orgs = await ctx.db
    .select({
      id: organization.id,
      name: organization.name,
      createdAt: organization.createdAt,
      websiteUrl: agencySettings.websiteUrl,
      widget: agencySettings.widget,
      sync: agencySettings.websiteSync,
      importProfile: agencySettings.importProfile,
      status: agencyAccounts.status,
      notes: agencyAccounts.notes,
      releaseGroup: agencyAccounts.releaseGroup,
      features: agencyAccounts.features,
    })
    .from(organization)
    .leftJoin(agencySettings, eq(agencySettings.agencyId, organization.id))
    .leftJoin(agencyAccounts, eq(agencyAccounts.agencyId, organization.id))
    .where(ids ? inArray(organization.id, ids) : undefined)
    .orderBy(organization.name);
  const f = await figures(ctx, ids, now);
  const platform = platformAgencyId();
  return orgs.map((o) => {
    const status: AccountStatus = o.status ?? "trial";
    const sync = o.sync ?? {};
    const seenAt = o.widget?.seen?.lastAt ? new Date(o.widget.seen.lastAt) : null;
    const activeViewingAgents = f.viewingAgents.get(o.id) ?? 0;
    const row = {
      id: o.id,
      name: o.name,
      createdAt: o.createdAt,
      isPlatform: o.id === platform,
      status,
      notes: o.notes ?? null,
      releaseGroup: (o.releaseGroup ?? "standard") as ReleaseGroup,
      features: o.features ?? {},
      trialEndsAt: status === "trial" && o.id !== platform ? trialEndsAt(o.createdAt) : null,
      websiteUrl: o.websiteUrl ?? null,
      widgetSeenAt: seenAt,
      widgetSeenUrl: o.widget?.seen?.url ?? null,
      import: {
        found: sync.found ?? null,
        stated: (sync.overviews ?? []).some((x) => x.stated != null) ? (sync.overviews ?? []).reduce((sum, x) => sum + (x.stated ?? 0), 0) : null,
        lastRunAt: sync.lastRunAt ? new Date(sync.lastRunAt) : null,
        error: sync.error ?? null,
        short: shortOverviews(sync).map((x) => ({ url: x.url, stated: x.stated, found: x.found })),
        searching: Boolean(sync.discovery && !sync.discovery.doneAt),
      },
      importProfile: o.importProfile ?? {},
      activeAgents: f.activeAgents.get(o.id) ?? 0,
      logins: f.logins.get(o.id) ?? 0,
      activeViewingAgents,
      amount: monthlyAmount(activeViewingAgents),
      requests7d: f.requests7d.get(o.id) ?? 0,
      viewings7d: f.viewings7d.get(o.id) ?? 0,
      failedMessages7d: f.failed7d.get(o.id) ?? 0,
      agentsWithoutMailbox: f.withoutMailbox.get(o.id) ?? 0,
    };
    return {
      ...row,
      flags: row.isPlatform
        ? []
        : clientFlags(
            {
              status,
              createdAt: o.createdAt,
              websiteUrl: row.websiteUrl,
              widgetSeenAt: seenAt,
              sync,
              agentsWithoutMailbox: row.agentsWithoutMailbox,
              failedMessages7d: row.failedMessages7d,
              requests7d: row.requests7d,
              viewings7d: row.viewings7d,
            },
            now,
          ),
    };
  });
}

export type PlatformClient = Awaited<ReturnType<typeof clientRows>>[number];

export const listClients = defineTool({
  name: "platform_clients_list",
  description:
    "The Unbird team's list of client agencies: status, active viewing agents this month and what that costs, website widget and import, 7-day activity and red flags. Only for the platform agency's admins.",
  mutates: false,
  input: z.object({}),
  run: async (ctx) => {
    await assertPlatform(ctx);
    const now = new Date();
    const clients = await clientRows(ctx, null, now);
    const billable = clients.filter((c) => !c.isPlatform && (c.status === "paying" || c.status === "pilot"));
    return {
      clients,
      month: monthStart(now),
      totals: {
        clients: clients.filter((c) => !c.isPlatform && c.status !== "stopped").length,
        activeViewingAgents: billable.reduce((sum, c) => sum + c.activeViewingAgents, 0),
        amount: billable.filter((c) => c.status === "paying").reduce((sum, c) => sum + c.amount, 0),
        flagged: clients.filter((c) => c.flags.length).length,
      },
    };
  },
});

export const getClient = defineTool({
  name: "platform_client_get",
  description: "One client agency for the Unbird team: its figures and flags, agents with login, mailbox and calendar, its settings, import profile, features and recent activity.",
  mutates: false,
  input: z.object({ agencyId: z.string() }),
  run: async (ctx, input) => {
    await assertPlatform(ctx);
    await assertClient(ctx, input.agencyId);
    const now = new Date();
    const [client] = await clientRows(ctx, [input.agencyId], now);
    const target: ToolContext = { db: ctx.db, agencyId: input.agencyId, actor: ctx.actor };
    const month = monthStart(now);
    const monthEnd = zonedTime({ ...zonedDay(month, 32), day: 1 });
    const [team, logins, connections, viewingsByAgent, members, recent, [settings]] = await Promise.all([
      ctx.db
        .select({ id: agents.id, name: agents.name, email: agents.email, active: agents.active, source: agents.source })
        .from(agents)
        .where(eq(agents.agencyId, input.agencyId))
        .orderBy(desc(agents.active), agents.name),
      agentLogins(target),
      ctx.db
        .select({ agentId: calendarConnections.agentId, accountEmail: calendarConnections.accountEmail, provider: calendarConnections.provider, scopes: calendarConnections.scopes, status: calendarConnections.status })
        .from(calendarConnections)
        .where(eq(calendarConnections.agencyId, input.agencyId)),
      ctx.db
        .select({ agentId: appointments.agentId, count: sql<number>`count(*)::int` })
        .from(appointments)
        .where(and(eq(appointments.agencyId, input.agencyId), eq(appointments.type, "viewing"), sql`${appointments.status} <> 'cancelled'`, gte(appointments.startsAt, month), lt(appointments.startsAt, monthEnd)))
        .groupBy(appointments.agentId),
      ctx.db
        .select({ email: user.email, name: user.name, role: member.role, createdAt: member.createdAt })
        .from(member)
        .innerJoin(user, eq(user.id, member.userId))
        .where(eq(member.organizationId, input.agencyId))
        .orderBy(user.name),
      ctx.db
        .select({ id: events.id, type: events.type, actorType: events.actorType, createdAt: events.createdAt })
        .from(events)
        .where(eq(events.agencyId, input.agencyId))
        .orderBy(desc(events.createdAt))
        .limit(25),
      ctx.db
        .select({ widget: agencySettings.widget, branding: agencySettings.branding, automations: agencySettings.automations })
        .from(agencySettings)
        .where(eq(agencySettings.agencyId, input.agencyId)),
    ]);
    const thisMonth = new Map(viewingsByAgent.map((r) => [r.agentId, r.count]));
    const live = connections.filter((c) => c.status === "active");
    return {
      ...client!,
      agents: team.map((a) => {
        const mine = live.filter((c) => c.agentId === a.id);
        const login = logins.get(a.id);
        return {
          ...a,
          login: login?.status ?? "none",
          role: login?.status === "member" ? login.role : null,
          mailbox: mine.find((c) => c.scopes.includes("mail"))?.accountEmail ?? null,
          calendar: mine.some((c) => c.scopes.includes("calendar")),
          viewingsThisMonth: thisMonth.get(a.id) ?? 0,
        };
      }),
      officeMailboxes: live.filter((c) => c.agentId === null).map((c) => ({ email: c.accountEmail, provider: c.provider })),
      logins: members,
      recent,
      settings: {
        size: settings?.widget.size ?? "medium",
        valuationLauncher: settings?.widget.valuationLauncher ?? true,
        bookingLauncher: settings?.widget.bookingLauncher ?? true,
        brandColor: settings?.branding.primaryColor ?? null,
        siteBuilder: settings?.widget.siteBuilder ?? null,
        automations: settings?.automations ?? {},
      },
      featureStates: featureList.map((feature) => ({
        ...feature,
        own: client!.features[feature.key] ?? null,
        on: featureOn(feature, { releaseGroup: client!.releaseGroup, features: client!.features }),
      })),
    };
  },
});

export const updateClient = defineTool({
  name: "platform_client_update",
  description: "Change the Unbird team's own record of a client: status (trial, pilot, paying, paused, stopped), internal notes, release group (early or standard) and features turned on or off for this office (null: as its group).",
  mutates: true,
  input: z.object({
    agencyId: z.string(),
    status: z.enum(["trial", "pilot", "paying", "paused", "stopped"]).optional(),
    notes: z.string().max(5000).nullable().optional(),
    releaseGroup: z.enum(["early", "standard"]).optional(),
    features: z.record(z.string(), z.boolean().nullable()).optional(),
  }),
  run: async (ctx, input) => {
    await assertPlatform(ctx);
    const client = await assertClient(ctx, input.agencyId);
    const [current] = await ctx.db.select().from(agencyAccounts).where(eq(agencyAccounts.agencyId, input.agencyId));
    const features = { ...current?.features };
    for (const [key, value] of Object.entries(input.features ?? {})) {
      if (!featureList.some((f) => f.key === key)) throw new PlatformError(`Unknown feature: ${key}`);
      if (value === null) delete features[key];
      else features[key] = value;
    }
    const values = {
      status: input.status ?? current?.status ?? "trial",
      notes: input.notes === undefined ? (current?.notes ?? null) : input.notes?.trim() || null,
      releaseGroup: input.releaseGroup ?? current?.releaseGroup ?? "standard",
      features,
    };
    await ctx.db
      .insert(agencyAccounts)
      .values({ agencyId: input.agencyId, ...values })
      .onConflictDoUpdate({ target: agencyAccounts.agencyId, set: values });
    const { notes: _, ...logged } = values;
    await recordEvent(ctx, { type: "platform.client_updated", subjectType: "agency", subjectId: input.agencyId, data: { agency: client.name, ...logged, notesChanged: input.notes !== undefined } });
    return values;
  },
});

export const lookAlong = defineTool({
  name: "platform_look_along",
  description:
    "Log that someone of the Unbird team starts or stops looking along, read-only, in a client's back office (for support). Logged in the platform agency and in the client's own activity.",
  mutates: true,
  input: z.object({ agencyId: z.string(), stop: z.boolean().default(false) }),
  run: async (ctx, input) => {
    await assertPlatform(ctx);
    const client = await assertClient(ctx, input.agencyId);
    const type = input.stop ? "platform.look_along_stopped" : "platform.look_along_started";
    await recordEvent(ctx, { type, subjectType: "agency", subjectId: input.agencyId, data: { agency: client.name } });
    // The agency sees in its own log that Unbird looked along (we are its processor).
    await recordEvent({ ...ctx, agencyId: input.agencyId }, { type, subjectType: "agency", subjectId: input.agencyId, data: { by: "Unbird" } });
    return { agencyId: client.id, name: client.name };
  },
});
