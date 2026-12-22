"use server";

import { clientContext, PlatformError, runTool, tools } from "@viewing/core";
import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import type { ActionResult } from "@/components/action-form";
import { getPlatformContext, LOOK_ALONG_COOKIE } from "@/lib/context";
import { getT } from "@/lib/i18n/server";

/*
 * The client back office (Unbird team only). Every action checks the platform agency's admin again in the tools;
 * changes to a client run that client's own tools through `clientContext`, logged on both sides.
 */

const text = (data: FormData, name: string) => String(data.get(name) ?? "").trim();
const lines = (data: FormData, name: string) =>
  text(data, name)
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);

async function attempt(work: () => Promise<string>): Promise<ActionResult> {
  try {
    return { ok: await work() };
  } catch (error) {
    if (error instanceof PlatformError || error instanceof Error) return { error: error.message };
    throw error;
  }
}

export async function updateAccountAction(agencyId: string, _: ActionResult, data: FormData): Promise<ActionResult> {
  const t = await getT();
  return attempt(async () => {
    await runTool(tools.updateClient, await getPlatformContext(), {
      agencyId,
      status: text(data, "status") as "trial",
      releaseGroup: text(data, "releaseGroup") as "standard",
      notes: text(data, "notes") || null,
    });
    revalidatePath("/platform");
    return t("Saved");
  });
}

export async function updateFeaturesAction(agencyId: string, _: ActionResult, data: FormData): Promise<ActionResult> {
  const t = await getT();
  return attempt(async () => {
    const features: Record<string, boolean | null> = {};
    for (const [key, value] of data.entries()) {
      if (!key.startsWith("feature:")) continue;
      features[key.slice("feature:".length)] = value === "on" ? true : value === "off" ? false : null;
    }
    await runTool(tools.updateClient, await getPlatformContext(), { agencyId, features });
    revalidatePath(`/platform/${agencyId}`);
    return t("Saved");
  });
}

const automationKeys = ["reminders", "followUps", "noShows", "nudges", "agentAlerts"] as const;

export async function updateClientSettingsAction(agencyId: string, _: ActionResult, data: FormData): Promise<ActionResult> {
  const t = await getT();
  return attempt(async () => {
    const ctx = await clientContext(await getPlatformContext(), agencyId, "settings");
    await runTool(tools.updateWidgetSettings, ctx, {
      size: text(data, "size") as "medium",
      bookingLauncher: data.get("bookingLauncher") === "on",
      valuationLauncher: data.get("valuationLauncher") === "on",
    });
    const colour = text(data, "brandColor");
    const before = await runTool(tools.getWidgetSettings, ctx, {});
    if ((colour || null) !== before.brandColor && (colour || before.colourChosen)) {
      await runTool(tools.updateBrandColour, ctx, { brandColor: colour || null });
    }
    await runTool(tools.updateAutomationSettings, ctx, Object.fromEntries(automationKeys.map((key) => [key, data.get(key) === "on"])));
    revalidatePath(`/platform/${agencyId}`);
    return t("Saved");
  });
}

export async function updateImportProfileAction(agencyId: string, _: ActionResult, data: FormData): Promise<ActionResult> {
  const t = await getT();
  return attempt(async () => {
    const ctx = await clientContext(await getPlatformContext(), agencyId, "import profile");
    await runTool(tools.updateImportProfile, ctx, { overviews: lines(data, "overviews"), skip: lines(data, "skip"), browser: data.get("browser") === "on" });
    revalidatePath(`/platform/${agencyId}`);
    return t("Saved. It counts from the next search of the website.");
  });
}

/** Runs the import now for about 45 seconds; `fresh` searches the website again from the home page first. */
export async function runImportAction(agencyId: string, fresh: boolean, _: ActionResult): Promise<ActionResult> {
  const t = await getT();
  return attempt(async () => {
    const ctx = await clientContext(await getPlatformContext(), agencyId, fresh ? "new website search" : "import now");
    if (fresh) await runTool(tools.restartWebsiteSearch, ctx, {});
    const result = await runTool(tools.importWebsiteListings, ctx, { budgetSeconds: 45 });
    revalidatePath(`/platform/${agencyId}`);
    const summary = t("{found} listings on offer, {created} new, {removed} removed.", { found: result.found ?? 0, created: result.created ?? 0, removed: result.removed ?? 0 });
    return result.searching || result.remaining ? `${summary} ${t("Not done yet: the next run continues.")}` : summary;
  });
}

export async function startLookAlongAction(agencyId: string) {
  await runTool(tools.lookAlong, await getPlatformContext(), { agencyId });
  (await cookies()).set(LOOK_ALONG_COOKIE, agencyId, { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/", maxAge: 2 * 3600 });
  redirect("/");
}

export async function stopLookAlongAction() {
  const jar = await cookies();
  const agencyId = jar.get(LOOK_ALONG_COOKIE)?.value;
  jar.delete(LOOK_ALONG_COOKIE);
  if (!agencyId) redirect("/platform");
  await runTool(tools.lookAlong, await getPlatformContext(), { agencyId, stop: true }).catch(() => undefined);
  redirect(`/platform/${agencyId}`);
}
