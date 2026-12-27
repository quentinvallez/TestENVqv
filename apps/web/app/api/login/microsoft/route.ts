import { authorizeUrl, oauthConfigured } from "@viewing/core";
import { cookies } from "next/headers";
import { createState, redirectUri, stateCookie } from "@/lib/oauth-state";

export const dynamic = "force-dynamic";

/**
 * "Sign in with Microsoft" on the login page. Asks for the same Outlook access as "Connect Outlook", so signing in
 * also connects the agent's calendar and lead emails; `?basic=1` signs in only (when the company's IT admin hasn't
 * approved Outlook access yet). Comes back to the Outlook callback, which finds the existing login.
 */
export async function GET(request: Request) {
  if (!oauthConfigured("microsoft")) return Response.redirect(new URL("/login", request.url), 302);
  const signInOnly = new URL(request.url).searchParams.get("basic") === "1";
  const { state, nonce } = createState({ agencyId: "", agentId: null, provider: "microsoft", login: { signInOnly } });
  (await cookies()).set(stateCookie, nonce, { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", maxAge: 600, path: "/api/calendar" });
  return Response.redirect(authorizeUrl("microsoft", { redirectUri: redirectUri(request, "microsoft"), state, signInOnly }), 302);
}
