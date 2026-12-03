"use client";

import { useActionState } from "react";
import { Button } from "@/components/ui";
import { useT } from "@/lib/i18n/client";
import type { AlertAddressesState } from "../valuations/actions";

/** The addresses that get an email about each new valuation request, one per line. */
export function ValuationAlertsForm({ action, addresses }: { action: (state: AlertAddressesState, form: FormData) => Promise<AlertAddressesState>; addresses: string[] }) {
  const t = useT();
  const [state, formAction, pending] = useActionState(action, undefined);
  return (
    <form action={formAction} className="flex flex-col gap-2">
      <label htmlFor="valuation-addresses" className="font-medium">
        {t("Email about each new valuation request")}
      </label>
      <textarea
        id="valuation-addresses"
        name="addresses"
        defaultValue={addresses.join("\n")}
        rows={Math.max(2, addresses.length + 1)}
        placeholder={"info@your-agency.be\nsales@your-agency.be"}
        className="w-full max-w-sm rounded-md border border-line bg-panel px-2.5 py-2 font-mono text-[12px] leading-5 outline-none focus:border-line-strong"
      />
      <p className="text-[12px] text-muted">
        {addresses.length
          ? t("One address per line, at most 10. Leave empty to send it to the agent of that area instead.")
          : t("Nobody chosen yet, so the agent of that area gets it. One address per line, at most 10.")}
      </p>
      <div className="flex items-center gap-2">
        <Button size="sm" disabled={pending}>
          {state?.done && !pending ? t("Saved") : t("Save")}
        </Button>
        {state?.error && <span className="text-[12px] text-danger">{state.error}</span>}
      </div>
    </form>
  );
}
