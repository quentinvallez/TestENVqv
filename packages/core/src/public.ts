import { and, db, eq, getTableColumns, gt, inArray, schema, sql } from "@viewing/db";
import { hashSignupToken, platformAgencyId } from "./tools/signups";
import type { ToolContext } from "./tool";
import { looksLikeListingUrl, normalizeUrl, sameSite } from "./website/extract";
import { previewPageHtml } from "./website/preview";

/*
 * Lookups for pages anyone can open without logging in: the booking page of a
 * listing and the manage link in a confirmation. They resolve which agency a
 * request belongs to; everything after that goes through tools as usual.
 */

/** A context for actions taken by a client (not a logged-in user) of an agency. */
export function publicContext(agencyId: string): ToolContext {
  return { db, agencyId, actor: { type: "contact", id: null } };
}

/** A context for work the platform does on its own for an agency, such as reading its website. */
export function systemContext(agencyId: string): ToolContext {
  return { db, agencyId, actor: { type: "system", id: null } };
}

export async function bookableListing(listingId: string) {
  const [row] = await db
    .select({
      listing: schema.listings,
      agencyName: schema.organization.name,
      branding: schema.agencySettings.branding,
      widgetSize: sql<schema.WidgetSize | null>`${schema.agencySettings.widget}->>'size'`,
    })
    .from(schema.listings)
    .innerJoin(schema.organization, eq(schema.organization.id, schema.listings.agencyId))
    .leftJoin(schema.agencySettings, eq(schema.agencySettings.agencyId, schema.listings.agencyId))
    .where(and(eq(schema.listings.id, listingId), eq(schema.listings.status, "active")));
  return row ?? null;
}

export async function appointmentByManageToken(token: string) {
  if (!/^[0-9a-f-]{36}$/i.test(token)) return null;
  const [row] = await db
    .select({
      appointment: schema.appointments,
      listing: schema.listings,
      agentName: schema.agents.name,
      agencyName: schema.organization.name,
      branding: schema.agencySettings.branding,
    })
    .from(schema.appointments)
    .innerJoin(schema.agents, eq(schema.agents.id, schema.appointments.agentId))
    .innerJoin(schema.organization, eq(schema.organization.id, schema.appointments.agencyId))
    .leftJoin(schema.listings, eq(schema.listings.id, schema.appointments.listingId))
    .leftJoin(schema.agencySettings, eq(schema.agencySettings.agencyId, schema.appointments.agencyId))
    .where(eq(schema.appointments.manageToken, token));
  return row ?? null;
}

export async function publicAgency(agencyId: string) {
  const [row] = await db
    .select({
      id: schema.organization.id,
      name: schema.organization.name,
      branding: schema.agencySettings.branding,
      widgetSize: sql<schema.WidgetSize | null>`${schema.agencySettings.widget}->>'size'`,
    })
    .from(schema.organization)
    .leftJoin(schema.agencySettings, eq(schema.agencySettings.agencyId, schema.organization.id))
    .where(eq(schema.organization.id, agencyId));
  return row ?? null;
}

/** Listings an agency shows on its public website. */
export async function publicListings(agencyId: string) {
  return db
    .select()
    .from(schema.listings)
    .where(and(eq(schema.listings.agencyId, agencyId), eq(schema.listings.status, "active")))
    .orderBy(schema.listings.createdAt);
}

/** The listing behind a reference shown on an agency's website, plus the names the widget looks for on the page. */
export async function widgetContext(agencyId: string, reference: string) {
  const [listing] = await db
    .select({ id: schema.listings.id })
    .from(schema.listings)
    .where(
      and(
        eq(schema.listings.agencyId, agencyId),
        eq(schema.listings.reference, reference),
        eq(schema.listings.status, "active"),
      ),
    );
  const agents = await db
    .select({ id: schema.agents.id, name: schema.agents.name })
    .from(schema.agents)
    .where(and(eq(schema.agents.agencyId, agencyId), eq(schema.agents.active, true)));
  return { listingId: listing?.id ?? null, agents };
}

function otherWww(url: string) {
  const parsed = new URL(url);
  parsed.hostname = parsed.hostname.startsWith("www.") ? parsed.hostname.slice(4) : `www.${parsed.hostname}`;
  return parsed.toString();
}

/** What widget.js shows on an agency's site on its own, without a placeholder. */
export async function widgetConfig(agencyId: string) {
  const [row] = await db
    .select({ name: schema.organization.name, branding: schema.agencySettings.branding, widget: schema.agencySettings.widget })
    .from(schema.organization)
    .leftJoin(schema.agencySettings, eq(schema.agencySettings.agencyId, schema.organization.id))
    .where(eq(schema.organization.id, agencyId));
  if (!row) return null;
  return {
    brand: row.branding?.primaryColor ?? null,
    bookingLauncher: row.widget?.bookingLauncher ?? true,
    size: row.widget?.size ?? "medium",
  };
}

/**
 * The listing behind a page of the agency's website, found by its address
 * (pages the importer read), plus the agents the widget looks for on the page.
 * `unknown` is true for a page on the agency's site we haven't read yet and
 * that looks like a listing; the caller has it read in the background.
 */
export async function widgetPage(agencyId: string, pageUrl: string) {
  const url = normalizeUrl(pageUrl);
  const [settings] = await db.select({ websiteUrl: schema.agencySettings.websiteUrl }).from(schema.agencySettings).where(eq(schema.agencySettings.agencyId, agencyId));
  if (!url || !settings?.websiteUrl || !sameSite(url, settings.websiteUrl)) return { listingId: null, agents: [], unknown: false };
  const [page] = await db
    .select({ kind: schema.websitePages.kind, listingId: schema.listings.id, status: schema.listings.status })
    .from(schema.websitePages)
    .leftJoin(schema.listings, eq(schema.listings.id, schema.websitePages.listingId))
    // The site may be visited with or without "www." while we stored one of the two.
    .where(and(eq(schema.websitePages.agencyId, agencyId), inArray(schema.websitePages.url, [url, otherWww(url)])));
  // Only listings on offer take bookings: under option, sold or rented, the planner stays away.
  const bookable = page?.listingId && page.status === "active";
  if (!bookable) return { listingId: null, agents: [], unknown: !page && looksLikeListingUrl(url, settings.websiteUrl) };
  const agents = await db
    .select({ id: schema.agents.id, name: schema.agents.name })
    .from(schema.agents)
    .where(and(eq(schema.agents.agencyId, agencyId), eq(schema.agents.active, true)));
  return { listingId: page.listingId, agents, unknown: false };
}

/** Public details of the agent responsible for a listing, as an agency site shows them. */
export async function listingAgent(listingId: string) {
  const [row] = await db
    .select({ id: schema.agents.id, name: schema.agents.name, email: schema.agents.email, phone: schema.agents.phone, color: schema.agents.color })
    .from(schema.listings)
    .innerJoin(schema.agents, eq(schema.agents.id, schema.listings.agentId))
    .where(eq(schema.listings.id, listingId));
  return row ?? null;
}

/**
 * The agency and home behind an owner's or tenant's private link. The link stops
 * working once the listing is sold, rented or archived.
 */
export async function occupantAgency(token: string) {
  if (!/^[0-9a-f-]{36}$/i.test(token)) return null;
  const [row] = await db
    .select({ agencyId: schema.listingOccupants.agencyId, agencyName: schema.organization.name, branding: schema.agencySettings.branding, status: schema.listings.status })
    .from(schema.listingOccupants)
    .innerJoin(schema.listings, eq(schema.listings.id, schema.listingOccupants.listingId))
    .innerJoin(schema.organization, eq(schema.organization.id, schema.listingOccupants.agencyId))
    .leftJoin(schema.agencySettings, eq(schema.agencySettings.agencyId, schema.listingOccupants.agencyId))
    .where(eq(schema.listingOccupants.token, token));
  if (!row || ["sold", "rented", "archived"].includes(row.status)) return null;
  return row;
}

/** A widget preview by the secret in its link, while it hasn't expired. */
export async function previewByToken(token: string) {
  if (!/^[\w-]{16,40}$/.test(token)) return null;
  const { pages, ...columns } = getTableColumns(schema.widgetPreviews);
  const [row] = await db
    .select({
      ...columns,
      // Which of their pages were kept, without loading them.
      ownPages: sql<{ home: boolean; listings: boolean[] } | null>`case when ${pages} is null then null else jsonb_build_object(
        'home', ${pages}->>'home' is not null,
        'listings', (select coalesce(jsonb_agg(page <> 'null'::jsonb), '[]'::jsonb) from jsonb_array_elements(${pages}->'listings') page)) end`,
    })
    .from(schema.widgetPreviews)
    .where(eq(schema.widgetPreviews.token, token));
  return row && row.expiresAt > new Date() ? row : null;
}

/** One of the agency's pages kept with a preview ("home" or a listing's position), ready to show in its sandbox. */
export async function previewPage(token: string, which: string): Promise<string | null> {
  if (!/^[\w-]{16,40}$/.test(token)) return null;
  const [row] = await db
    .select({ site: schema.widgetPreviews.site, listings: schema.widgetPreviews.listings, pages: schema.widgetPreviews.pages, expiresAt: schema.widgetPreviews.expiresAt })
    .from(schema.widgetPreviews)
    .where(eq(schema.widgetPreviews.token, token));
  if (!row?.pages || row.expiresAt <= new Date()) return null;
  const index = which === "home" ? -1 : /^\d{1,2}$/.test(which) ? Number(which) : NaN;
  const html = index === -1 ? row.pages.home : row.pages.listings[index];
  const url = index === -1 ? row.site : row.listings[index]?.url;
  return html && url ? previewPageHtml(html, url) : null;
}

/** An invitation to log in, for the page its link opens: who it is for and whether it still works. */
export async function invitationForLink(invitationId: string) {
  const [row] = await db
    .select({ invitation: schema.invitation, agencyName: schema.organization.name })
    .from(schema.invitation)
    .innerJoin(schema.organization, eq(schema.organization.id, schema.invitation.organizationId))
    .where(eq(schema.invitation.id, invitationId));
  if (!row) return null;
  const { invitation } = row;
  const email = invitation.email.toLowerCase();
  const [agent] = await db
    .select({ id: schema.agents.id, name: schema.agents.name })
    .from(schema.agents)
    .where(and(eq(schema.agents.agencyId, invitation.organizationId), sql`lower(${schema.agents.email}) = ${email}`));
  const [existing] = await db.select({ id: schema.user.id }).from(schema.user).where(sql`lower(${schema.user.email}) = ${email}`);
  return {
    id: invitation.id,
    agencyId: invitation.organizationId,
    agencyName: row.agencyName,
    email: invitation.email,
    agentId: agent?.id ?? null,
    agentName: agent?.name ?? null,
    hasAccount: Boolean(existing),
    state: invitation.status !== "pending" ? (invitation.status as "accepted" | "rejected" | "canceled") : invitation.expiresAt.getTime() < Date.now() ? ("expired" as const) : ("pending" as const),
  };
}

/** An approved workspace request, from the secret in its link (/join/<token>). */
export async function signupByToken(token: string) {
  const agencyId = platformAgencyId();
  if (!agencyId || token.length < 10) return null;
  const [row] = await db
    .select()
    .from(schema.signupRequests)
    .where(and(eq(schema.signupRequests.agencyId, agencyId), eq(schema.signupRequests.tokenHash, hashSignupToken(token))));
  if (!row) return null;
  const [existing] = await db.select({ id: schema.user.id }).from(schema.user).where(sql`lower(${schema.user.email}) = ${row.email.toLowerCase()}`);
  return {
    platformAgencyId: agencyId,
    agencyName: row.agencyName,
    website: row.website,
    name: row.name,
    email: row.email,
    language: row.language,
    hasAccount: Boolean(existing),
    state:
      row.status === "completed"
        ? ("used" as const)
        : row.status !== "approved"
          ? ("closed" as const)
          : (row.tokenExpiresAt?.getTime() ?? 0) < Date.now()
            ? ("expired" as const)
            : ("open" as const),
  };
}

/**
 * Whether a new login may be created for this email: only with an agent invitation still
 * open, or a workspace request we approved whose link still works. Nobody signs up on their own.
 */
export async function mayCreateLogin(email: string) {
  const address = email.trim().toLowerCase();
  const now = new Date();
  const [invited] = await db
    .select({ id: schema.invitation.id })
    .from(schema.invitation)
    .where(and(sql`lower(${schema.invitation.email}) = ${address}`, eq(schema.invitation.status, "pending"), gt(schema.invitation.expiresAt, now)))
    .limit(1);
  if (invited) return true;
  const [approved] = await db
    .select({ id: schema.signupRequests.id })
    .from(schema.signupRequests)
    .where(and(sql`lower(${schema.signupRequests.email}) = ${address}`, eq(schema.signupRequests.status, "approved"), gt(schema.signupRequests.tokenExpiresAt, now)))
    .limit(1);
  return Boolean(approved);
}

/** The agency a login belongs to (its oldest membership), for emails sent before anyone is logged in. */
export async function agencyOfUser(userId: string) {
  const [row] = await db
    .select({ agencyId: schema.member.organizationId })
    .from(schema.member)
    .where(eq(schema.member.userId, userId))
    .orderBy(schema.member.createdAt)
    .limit(1);
  return row?.agencyId ?? null;
}

/**
 * "Sign in with Microsoft" (login page): finds the login of the Microsoft account that signed in, by its verified
 * address (`signInAddresses`), never creating one: logins still only come from an invitation or an approved
 * workspace request. With `connect`, the account also becomes the agent's Outlook calendar and mailbox
 * (`connectOutlookAtSignIn`). The caller then starts the session for `userId`.
 */
export async function signInWithMicrosoft(input: { code: string; redirectUri: string; connect: boolean }) {
  const { exchangeCode, microsoftSignInAddresses } = await import("./integrations/oauth");
  const { credentials, capabilities } = await exchangeCode("microsoft", input.code, input.redirectUri);
  const addresses = await microsoftSignInAddresses(credentials.accessToken);
  if (addresses.length === 0) return { status: "no_login" as const, email: null };
  const [user] = await db
    .select({ id: schema.user.id })
    .from(schema.user)
    .where(inArray(sql`lower(${schema.user.email})`, addresses))
    .limit(1);
  if (!user) return { status: "no_login" as const, email: addresses[0]! };
  const agencyId = await agencyOfUser(user.id);
  let outlook: { agentId: string | null; result: "connected" | "refreshed" | "skipped" } = { agentId: null, result: "skipped" };
  if (agencyId && input.connect) {
    const { connectOutlookAtSignIn } = await import("./tools/channels");
    const ctx: ToolContext = { db, agencyId, actor: { type: "user", id: user.id } };
    outlook = await connectOutlookAtSignIn(ctx, { userId: user.id, accountEmail: addresses[0]!, credentials, capabilities }).catch((error) => {
      // Signing in still works; the agent can connect Outlook from their page.
      console.error("Connecting Outlook at sign-in failed", error);
      return { agentId: null, result: "skipped" as const };
    });
  }
  return { status: "ok" as const, userId: user.id, outlook };
}

/** What the privacy notice page of an agency shows: who is responsible, how to reach them, how long data is kept. */
export async function privacyNoticeFacts(agencyId: string) {
  const agency = await publicAgency(agencyId);
  if (!agency) return null;
  const [settings] = await db
    .select({ websiteUrl: schema.agencySettings.websiteUrl, automations: schema.agencySettings.automations })
    .from(schema.agencySettings)
    .where(eq(schema.agencySettings.agencyId, agencyId));
  const { automationSettings } = await import("./automations/rules");
  const { inboundAddress } = await import("./channels");
  // Requests go to a person: the agency's owner, else the inbox address.
  const [owner] = await db
    .select({ email: schema.user.email })
    .from(schema.member)
    .innerJoin(schema.user, eq(schema.user.id, schema.member.userId))
    .where(and(eq(schema.member.organizationId, agencyId), eq(schema.member.role, "owner")))
    .orderBy(schema.member.createdAt)
    .limit(1);
  return {
    name: agency.name,
    branding: agency.branding,
    websiteUrl: settings?.websiteUrl ?? null,
    contactEmail: owner?.email ?? (await inboundAddress(systemContext(agencyId))),
    retentionMonths: automationSettings(settings?.automations).retentionMonths,
  };
}

/** Where a short link in one of our messages (`/l/<code>`) leads, or null for an unknown code. */
export async function shortLinkTarget(code: string): Promise<string | null> {
  if (!/^[0-9A-Za-z]{10}$/.test(code)) return null;
  const [row] = await db.select({ target: schema.shortLinks.target }).from(schema.shortLinks).where(eq(schema.shortLinks.code, code));
  return row && /^https?:\/\//i.test(row.target) ? row.target : null;
}

export { platformAgencyId } from "./tools/signups";
