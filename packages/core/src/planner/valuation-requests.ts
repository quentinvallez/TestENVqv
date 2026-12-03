/*
 * Valuation requests (the "gratis schatting" on the agency's website) have their
 * own page, apart from viewing requests (owner's request). Their status is
 * derived, never stored. Pure, for tests.
 */

export const valuationStages = ["unconfirmed", "new", "visit_planned", "visited"] as const;
export type ValuationStage = (typeof valuationStages)[number];

export type ValuationFacts = {
  /** When the owner confirmed their phone; before that nothing else happened (no contact, no message). */
  verifiedAt: Date | null;
  /** The valuation visit, if one was booked and not cancelled. */
  visit: { startsAt: Date; status: string } | null;
};

export function valuationStage(f: ValuationFacts, now: Date): ValuationStage {
  if (!f.verifiedAt) return "unconfirmed";
  if (f.visit && (f.visit.status === "completed" || (f.visit.startsAt <= now && f.visit.status !== "no_show"))) return "visited";
  if (f.visit && f.visit.startsAt > now) return "visit_planned";
  return "new";
}
