import { adminConsentUrl, oauthConfigured } from "@viewing/core";
import { headers } from "next/headers";
import { AuthForm } from "@/components/auth-form";
import { getT } from "@/lib/i18n/server";

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ reset?: string; microsoft?: string; email?: string }> }) {
  const { reset, microsoft, email } = await searchParams;
  const t = await getT();
  const microsoftAvailable = oauthConfigured("microsoft");
  // Coming back from "Sign in with Microsoft" with a problem.
  let microsoftProblem: { text: string; adminLink?: string } | undefined;
  if (microsoftAvailable && microsoft === "nologin") {
    microsoftProblem = {
      text: email
        ? t("There is no Unbird login for {email}. Log in with your password, or ask your office for an invitation.", { email })
        : t("This Microsoft account has no Unbird login. Log in with your password, or ask your office for an invitation."),
    };
  } else if (microsoftAvailable && microsoft === "admin") {
    const h = await headers();
    const origin = process.env.APP_URL ?? `${h.get("x-forwarded-proto") ?? "https"}://${h.get("host")}`;
    microsoftProblem = {
      text: t("Your company only lets its IT administrator approve access to Outlook. Send them the approval link below (once for the whole office), or sign in without Outlook for now."),
      adminLink: adminConsentUrl({ redirectUri: new URL("/api/calendar/microsoft/callback", origin).toString() }),
    };
  } else if (microsoftAvailable && microsoft === "denied") {
    microsoftProblem = { text: t("Microsoft sign-in was cancelled.") };
  } else if (microsoftAvailable && microsoft === "failed") {
    microsoftProblem = { text: t("Signing in with Microsoft didn't work. Try again, or log in with your password.") };
  }
  return <AuthForm notice={reset ? t("Your new password is saved. Log in with it.") : undefined} microsoft={microsoftAvailable} microsoftProblem={microsoftProblem} />;
}
