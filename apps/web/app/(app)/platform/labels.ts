import type { ClientFlag } from "@viewing/core";
import { msg } from "@/lib/i18n";

export const statusLabels = {
  trial: { label: msg("Trial"), color: "var(--info)" },
  pilot: { label: msg("Pilot"), color: "var(--warning)" },
  paying: { label: msg("Paying"), color: "var(--success)" },
  paused: { label: msg("Paused"), color: "var(--line-strong)" },
  stopped: { label: msg("Stopped"), color: "var(--line-strong)" },
} as const;

export const flagLabels: Record<ClientFlag, string> = {
  trial_over: msg("Trial is over"),
  trial_ending: msg("Trial ends this week"),
  no_website: msg("No website yet"),
  import_error: msg("Website import fails"),
  import_short: msg("Import finds fewer listings than the site shows"),
  widget_not_seen: msg("Widget not seen on the site for a week"),
  messages_failed: msg("Messages not delivered this week"),
  agents_without_mailbox: msg("Agents without a connected mailbox"),
  quiet: msg("No requests or viewings this week"),
};

export const host = (url: string) => new URL(url).hostname.replace(/^www\./, "");
