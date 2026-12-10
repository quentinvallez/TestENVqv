"use client";

import { useActionState } from "react";
import { cn } from "@/lib/cn";
import { useT } from "@/lib/i18n/client";
import { Button } from "./ui";

export type ActionResult = { ok?: string; error?: string } | undefined;

/** A form whose server action answers with a short line under the button: saved, or what went wrong. */
export function ActionForm({
  action,
  submit,
  children,
  className,
  variant = "primary",
}: {
  action: (state: ActionResult, data: FormData) => Promise<ActionResult>;
  submit: string;
  children?: React.ReactNode;
  className?: string;
  variant?: "primary" | "secondary";
}) {
  const t = useT();
  const [state, run, pending] = useActionState(action, undefined);
  return (
    <form action={run} className={cn("flex flex-col gap-3", className)}>
      {children}
      <div className="flex flex-wrap items-center gap-2">
        <Button variant={variant} disabled={pending}>
          {pending ? t("Working…") : submit}
        </Button>
        {state?.ok && <span className="text-[12px] text-muted">{state.ok}</span>}
        {state?.error && <span className="text-[12px] text-danger">{state.error}</span>}
      </div>
    </form>
  );
}
