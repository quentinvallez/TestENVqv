"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { authClient } from "@/lib/auth-client";
import { Button } from "./ui";
import { useT } from "@/lib/i18n/client";

const inputClass =
  "h-9 w-full rounded-md border border-line bg-panel px-3 outline-none transition-colors placeholder:text-faint focus:border-line-strong focus:ring-2 focus:ring-hover";

function Field({ label, ...props }: React.InputHTMLAttributes<HTMLInputElement> & { label: string }) {
  return (
    <label className="flex flex-col gap-1.5">
      <span className="text-[12px] font-medium text-muted">{label}</span>
      <input className={inputClass} {...props} />
    </label>
  );
}

/** Microsoft's four squares, as Microsoft asks for its sign-in button. */
function MicrosoftLogo() {
  return (
    <svg viewBox="0 0 21 21" className="size-4" aria-hidden>
      <rect x="1" y="1" width="9" height="9" fill="#f25022" />
      <rect x="11" y="1" width="9" height="9" fill="#7fba00" />
      <rect x="1" y="11" width="9" height="9" fill="#00a4ef" />
      <rect x="11" y="11" width="9" height="9" fill="#ffb900" />
    </svg>
  );
}

const linkButton =
  "inline-flex h-9 items-center justify-center gap-2 rounded-full border border-line bg-panel px-3 text-[13px] font-medium whitespace-nowrap text-fg transition-colors hover:bg-hover";

/** What went wrong with "Sign in with Microsoft", with the IT admin's approval link when that is the reason. */
function MicrosoftProblem({ text, adminLink }: { text: string; adminLink?: string }) {
  const t = useT();
  const [copied, setCopied] = useState(false);
  return (
    <div className="flex flex-col gap-2 rounded-md border border-danger/30 bg-danger/5 px-3 py-2 text-danger">
      <p>{text}</p>
      {adminLink && (
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            className="inline-flex h-7 items-center rounded-full border border-line bg-panel px-2.5 text-[12px] font-medium text-fg hover:bg-hover"
            onClick={async () => {
              await navigator.clipboard.writeText(adminLink);
              setCopied(true);
              setTimeout(() => setCopied(false), 1500);
            }}
          >
            {copied ? t("Copied") : t("Copy the approval link")}
          </button>
          <a href="/api/login/microsoft?basic=1" className="inline-flex h-7 items-center rounded-full border border-line bg-panel px-2.5 text-[12px] font-medium text-fg hover:bg-hover">
            {t("Sign in without Outlook")}
          </a>
        </div>
      )}
    </div>
  );
}

/**
 * The login form. New logins come from an invitation or an approved workspace request, never from here; "Sign in
 * with Microsoft" only finds an existing login, and connects that agent's Outlook in the same step.
 */
export function AuthForm({ notice, microsoft, microsoftProblem }: { notice?: string; microsoft?: boolean; microsoftProblem?: { text: string; adminLink?: string } }) {
  const t = useT();
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    const get = (key: string) => String(form.get(key) ?? "").trim();
    setError(null);
    setPending(true);
    try {
      const { error } = await authClient.signIn.email({ email: get("email"), password: get("password") });
      if (error) throw new Error(error.code === "INVALID_EMAIL_OR_PASSWORD" ? t("Wrong email or password.") : error.message);
      router.push("/");
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : t("Something went wrong"));
      setPending(false);
    }
  }


  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-4">
      <div>
        <h1 className="text-[20px] font-semibold tracking-tight">{t("Log in")}</h1>
        <p className="mt-1 text-muted">{t("Welcome back.")}</p>
      </div>
      {notice && <p className="rounded-md border border-success/30 bg-success/5 px-3 py-2 text-success">{notice}</p>}
      {microsoftProblem && <MicrosoftProblem {...microsoftProblem} />}
      {microsoft && (
        <>
          {/* A plain link: the sign-in leaves for Microsoft and comes back here or into the app. */}
          <a href="/api/login/microsoft" className={linkButton}>
            <MicrosoftLogo />
            {t("Sign in with Microsoft")}
          </a>
          <p className="-mt-2 text-[12px] text-muted">{t("Also connects your Outlook calendar and lead emails.")}</p>
          <div className="flex items-center gap-3 text-[12px] text-faint">
            <span className="h-px flex-1 bg-line" />
            {t("or with your password")}
            <span className="h-px flex-1 bg-line" />
          </div>
        </>
      )}
      <Field label={t("Work email")} name="email" type="email" required autoComplete="email" placeholder="you@agency.be" />
      <Field label={t("Password")} name="password" type="password" required minLength={8} autoComplete="current-password" />
      <Link href="/forgot-password" className="-mt-2 self-end text-[12px] text-muted underline-offset-2 hover:text-fg hover:underline">
        {t("Forgot password?")}
      </Link>
      {error && <p className="rounded-md border border-danger/30 bg-danger/5 px-3 py-2 text-danger">{error}</p>}
      <Button variant="primary" className="h-9" disabled={pending}>
        {pending ? t("One moment…") : t("Log in")}
      </Button>
      <p className="text-center text-muted">
        {t("New agency?")}{" "}
        <Link href="/signup" className="text-fg underline-offset-2 hover:underline">
          {t("Request access")}
        </Link>
      </p>
    </form>
  );
}
