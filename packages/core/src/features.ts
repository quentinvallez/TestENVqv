import { eq, schema } from "@viewing/db";
import type { ReleaseGroup } from "@viewing/db/schema";
import type { ToolContext } from "./tool";

/*
 * Features rolled out office by office. A new feature is listed here with who
 * gets it: nobody yet ("off"), the offices in the early group ("early"), or
 * everyone ("all"). The Unbird team can turn it on or off for one office in
 * the client back office, whatever its group. Code checks `hasFeature`.
 * Once a feature is "all" for a while, remove it here and in the code.
 *
 * A code fix for one client's website (their listings aren't read right) goes the same way: list it with rollout
 * "off", check `await hasFeature(ctx, "<key>")` in the reading code, and turn it on for that office only. Other
 * offices keep the code they had until the fix is set to "early" or "all". Fixes that are only data (an overview
 * page to add, addresses to leave out, a browser) go in the office's import profile instead, without a release.
 */

export type FeatureRollout = "off" | "early" | "all";
export type Feature = { key: string; label: string; description: string; rollout: FeatureRollout };

/** Features being rolled out now. Labels and descriptions are English keys, translated in the back office. */
export const featureList: Feature[] = [];

export type FeatureAccount = { releaseGroup: ReleaseGroup; features: Record<string, boolean> } | null | undefined;

/** Whether an office has a feature: its own switch first, then its group. */
export function featureOn(feature: Pick<Feature, "key" | "rollout">, account: FeatureAccount): boolean {
  const own = account?.features[feature.key];
  if (own !== undefined) return own;
  if (feature.rollout === "all") return true;
  return feature.rollout === "early" && account?.releaseGroup === "early";
}

/** Whether the agency in `ctx` has the feature. An unknown key is off. */
export async function hasFeature(ctx: ToolContext, key: string, list: Feature[] = featureList): Promise<boolean> {
  const feature = list.find((f) => f.key === key);
  if (!feature) return false;
  const [account] = await ctx.db
    .select({ releaseGroup: schema.agencyAccounts.releaseGroup, features: schema.agencyAccounts.features })
    .from(schema.agencyAccounts)
    .where(eq(schema.agencyAccounts.agencyId, ctx.agencyId));
  return featureOn(feature, account);
}
