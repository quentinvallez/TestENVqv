import type { AccountStatus, WebsiteSync } from "@viewing/db/schema";

/*
 * What the Unbird team watches per client agency in the client back office
 * (/platform): the bill (active viewing agents × price) and red flags. Pure,
 * so the rules are tested without a database.
 */

/** Price per active viewing agent per month, in euro (decided 2026-12-03). */
export const PRICE_PER_AGENT = 49;
/** A new workspace's trial, from the day it was created. */
export const TRIAL_DAYS = 30;

const DAY = 86_400_000;

export type ClientFlag =
  | "no_website"
  | "widget_not_seen"
  | "import_error"
  | "import_short"
  | "agents_without_mailbox"
  | "messages_failed"
  | "quiet"
  | "trial_ending"
  | "trial_over";

export type ClientHealthInput = {
  status: AccountStatus;
  createdAt: Date;
  websiteUrl: string | null;
  /** When widget.js last ran on a page. */
  widgetSeenAt: Date | null;
  sync: WebsiteSync;
  agentsWithoutMailbox: number;
  failedMessages7d: number;
  requests7d: number;
  viewings7d: number;
};

/** The day the trial ends: 30 days after the workspace was created. */
export const trialEndsAt = (createdAt: Date) => new Date(createdAt.getTime() + TRIAL_DAYS * DAY);

/** Overviews read to their last page that hold fewer listings than they say they have. */
export function shortOverviews(sync: WebsiteSync) {
  return (sync.overviews ?? []).filter((o) => o.complete && o.stated != null && o.found < o.stated);
}

/**
 * Red flags, worst first. Paused and stopped clients only show what is wrong
 * with their bill (nothing), so they don't crowd the list.
 */
export function clientFlags(c: ClientHealthInput, now = new Date()): ClientFlag[] {
  if (c.status === "paused" || c.status === "stopped") return [];
  const flags: ClientFlag[] = [];
  const age = now.getTime() - c.createdAt.getTime();
  if (c.status === "trial") {
    const left = trialEndsAt(c.createdAt).getTime() - now.getTime();
    if (left <= 0) flags.push("trial_over");
    else if (left <= 7 * DAY) flags.push("trial_ending");
  }
  if (!c.websiteUrl) flags.push("no_website");
  else {
    if (c.sync.error) flags.push("import_error");
    else if (shortOverviews(c.sync).length) flags.push("import_short");
    // A week to put the line on the site; after that it must keep running.
    if (age > 7 * DAY && (!c.widgetSeenAt || now.getTime() - c.widgetSeenAt.getTime() > 7 * DAY)) flags.push("widget_not_seen");
  }
  if (c.failedMessages7d > 0) flags.push("messages_failed");
  if (c.agentsWithoutMailbox > 0) flags.push("agents_without_mailbox");
  if (age > 14 * DAY && c.requests7d === 0 && c.viewings7d === 0) flags.push("quiet");
  return flags;
}

/** What the client pays this month: each agent with at least one viewing in the month counts. */
export const monthlyAmount = (activeViewingAgents: number) => activeViewingAgents * PRICE_PER_AGENT;
