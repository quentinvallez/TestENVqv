import "server-only";
import { and, db, eq, schema } from "@viewing/db";
import { isPlatformAdmin, type ToolContext } from "@viewing/core";
import { platformAgencyId } from "@viewing/core/public";
import { cookies, headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { cache } from "react";
import { auth } from "./auth";

/** The cookie that says which client agency someone of the Unbird team is looking along in (read-only). */
export const LOOK_ALONG_COOKIE = "unbird-look-along";

/** The signed-in user and their own agency, whatever they are looking along in. */
const ownSession = cache(async () => {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) redirect("/login");

  let agencyId = session.session.activeOrganizationId;
  if (!agencyId) {
    const [membership] = await db
      .select({ organizationId: schema.member.organizationId })
      .from(schema.member)
      .where(eq(schema.member.userId, session.user.id))
      .limit(1);
    if (!membership) redirect("/onboarding");
    agencyId = membership.organizationId;
  }

  const agency = await db.query.organization.findFirst({ where: eq(schema.organization.id, agencyId) });
  if (!agency) redirect("/onboarding");
  const [membership] = await db
    .select({ role: schema.member.role })
    .from(schema.member)
    .where(and(eq(schema.member.userId, session.user.id), eq(schema.member.organizationId, agency.id)));
  if (!membership) redirect("/onboarding");
  const role = membership.role as "owner" | "admin" | "member";
  const isAdmin = role === "owner" || role === "admin";
  /** An admin of the platform agency: the Unbird team, who see the client back office. */
  const platformAdmin = isAdmin && agency.id === platformAgencyId();
  return { user: session.user, agency, role, isAdmin, platformAdmin, lookAlong: null as { agencyId: string; name: string } | null };
});

/**
 * The signed-in user and the agency they work in, or a redirect to login/onboarding. For the Unbird team looking
 * along in a client's back office: that client's agency, read-only (`lookAlong` set; tools refuse every change).
 */
export const getSession = cache(async () => {
  const own = await ownSession();
  const target = (await cookies()).get(LOOK_ALONG_COOKIE)?.value;
  if (!target || !own.platformAdmin || target === own.agency.id || !(await isPlatformAdmin(db, own.user.id))) return own;
  const agency = await db.query.organization.findFirst({ where: eq(schema.organization.id, target) });
  if (!agency) return own;
  return { ...own, agency, role: "admin" as const, isAdmin: true, lookAlong: { agencyId: agency.id, name: agency.name } };
});

/** For actions only the agency's owner and admins may take: settings and logins. */
export async function requireAdmin() {
  const session = await getSession();
  if (session.lookAlong) throw new Error("You are looking along in read-only mode: nothing can be changed here.");
  if (!session.isAdmin) throw new Error("Only admins can change this.");
  return session;
}

/** Tool context of the platform agency for the client back office; anyone else gets a 404. */
export async function getPlatformContext(): Promise<ToolContext> {
  const own = await ownSession();
  if (!own.platformAdmin) notFound();
  return { db, agencyId: own.agency.id, actor: { type: "user", id: own.user.id } };
}

/** Tool context for the signed-in user, scoped to their agency. */
export async function getToolContext(): Promise<ToolContext> {
  const { user, agency, lookAlong } = await getSession();
  return { db, agencyId: agency.id, actor: { type: "user", id: user.id }, ...(lookAlong ? { readOnly: true } : {}) };
}
