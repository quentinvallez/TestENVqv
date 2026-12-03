"use server";

import { runTool, tools } from "@viewing/core";
import { revalidatePath } from "next/cache";
import { getToolContext, requireAdmin } from "@/lib/context";
import { getT } from "@/lib/i18n/server";

export type AlertAddressesState = { error?: string; done?: boolean } | undefined;

/** Settings → Valuation requests: who gets an email about each new request (several addresses, one per line or comma-separated). */
export async function valuationAlertAddressesAction(_state: AlertAddressesState, form: FormData): Promise<AlertAddressesState> {
  const t = await getT();
  await requireAdmin();
  const addresses = String(form.get("addresses") ?? "")
    .split(/[\s,;]+/)
    .map((a) => a.trim())
    .filter(Boolean);
  try {
    await runTool(tools.setValuationAlertAddresses, await getToolContext(), { addresses });
  } catch {
    return { error: t("Check the addresses: one valid email address per line, at most 10.") };
  }
  revalidatePath("/settings");
  return { done: true };
}
