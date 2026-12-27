import { needsAdminConsent, runTool, tools } from "@viewing/core";
import { signInWithMicrosoft } from "@viewing/core/public";
import { cookies, headers } from "next/headers";
import { auth } from "@/lib/auth";
import { getToolContext } from "@/lib/context";
import { readState, redirectUri, stateCookie } from "@/lib/oauth-state";

export const dynamic = "force-dynamic";

export async function GET(request: Request, { params }: { params: Promise<{ provider: string }> }) {
  const { provider } = await params;
  const url = new URL(request.url);
  // A Microsoft 365 admin approving the app for their company (link from the agent page). They may have no account here.
  if (url.searchParams.get("state") === "admin_consent") {
    const ok = url.searchParams.get("admin_consent")?.toLowerCase() === "true";
    return new Response(
      ok
        ? "Approved. Everyone in your organisation can now connect Outlook to the planner. You can close this page."
        : "The approval did not go through. Sign in with a Microsoft 365 administrator account and try the link again.",
      { status: ok ? 200 : 400, headers: { "content-type": "text/plain; charset=utf-8" } },
    );
  }
  const jar = await cookies();
  const state = readState(url.searchParams.get("state"), jar.get(stateCookie)?.value);
  jar.delete({ name: stateCookie, path: "/api/calendar" });
  if (state?.login && provider === "microsoft") return microsoftLogin(request, url, state.login.signInOnly);
  const ctx = await getToolContext();
  if (!state || state.provider !== provider || state.agencyId !== ctx.agencyId) return new Response("This connection link expired; please try again.", { status: 400 });

  const back = new URL(state.agentId ? `/agents/${state.agentId}` : "/settings", url.origin);
  const code = url.searchParams.get("code");
  if (!code) {
    const error = url.searchParams.get("error");
    back.searchParams.set("connect", needsAdminConsent(error, url.searchParams.get("error_description")) ? "admin" : error === "access_denied" ? "denied" : "failed");
    return Response.redirect(back, 302);
  }
  try {
    const connected = await runTool(tools.connectCalendar, ctx, { agentId: state.agentId, provider: state.provider, code, redirectUri: redirectUri(request, provider) });
    // Outlook allowed reading lead emails: start right away (replaces the forwarding rule).
    if (connected.scopes.includes("leads")) {
      await runTool(tools.startMailboxLeads, ctx, { connectionId: connected.connectionId }).catch((error) => console.error("Starting lead reading failed", error));
    }
    back.searchParams.set("connect", "ok");
  } catch (error) {
    console.error("Calendar connection failed", error);
    back.searchParams.set("connect", "failed");
  }
  return Response.redirect(back, 302);
}

/**
 * "Sign in with Microsoft" comes back here too (the same redirect address as connecting Outlook, so the app
 * registration needs nothing new). Finds the existing login of that account, connects its Outlook when allowed
 * and starts the session. Problems go back to the login page, which explains them.
 */
async function microsoftLogin(request: Request, url: URL, signInOnly: boolean) {
  const login = new URL("/login", url.origin);
  const code = url.searchParams.get("code");
  if (!code) {
    const error = url.searchParams.get("error");
    login.searchParams.set("microsoft", needsAdminConsent(error, url.searchParams.get("error_description")) ? "admin" : error === "access_denied" ? "denied" : "failed");
    return Response.redirect(login, 302);
  }
  try {
    const result = await signInWithMicrosoft({ code, redirectUri: redirectUri(request, "microsoft"), connect: !signInOnly });
    if (result.status === "no_login") {
      login.searchParams.set("microsoft", "nologin");
      if (result.email) login.searchParams.set("email", result.email);
      return Response.redirect(login, 302);
    }
    await auth.api.signInCheckedUser({ body: { userId: result.userId }, headers: await headers() });
    // First time Outlook got connected this way: show it on the agent's page.
    const next = result.outlook.result === "connected" && result.outlook.agentId ? `/agents/${result.outlook.agentId}?connect=ok` : "/";
    return Response.redirect(new URL(next, url.origin), 302);
  } catch (error) {
    console.error("Sign in with Microsoft failed", error);
    login.searchParams.set("microsoft", "failed");
    return Response.redirect(login, 302);
  }
}
