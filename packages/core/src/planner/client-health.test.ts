import { describe, expect, it } from "vitest";
import { clientFlags, monthlyAmount, trialEndsAt, type ClientHealthInput } from "./client-health";

const now = new Date("2026-12-10T12:00:00Z");
const days = (n: number) => new Date(now.getTime() - n * 86_400_000);
const healthy: ClientHealthInput = {
  status: "paying",
  createdAt: days(60),
  websiteUrl: "https://www.immo-peeters.be",
  widgetSeenAt: days(1),
  sync: { found: 40, overviews: [{ url: "https://www.immo-peeters.be/te-koop", stated: 40, found: 40, pages: 2, via: "links", complete: true }] },
  agentsWithoutMailbox: 0,
  failedMessages7d: 0,
  requests7d: 3,
  viewings7d: 2,
};

describe("client health", () => {
  it("has no flags for a client that runs well", () => {
    expect(clientFlags(healthy, now)).toEqual([]);
  });

  it("flags a widget not seen for a week, an import error or a short overview, failed messages, agents without mailbox and a quiet office", () => {
    expect(clientFlags({ ...healthy, widgetSeenAt: days(8) }, now)).toEqual(["widget_not_seen"]);
    expect(clientFlags({ ...healthy, widgetSeenAt: null }, now)).toEqual(["widget_not_seen"]);
    expect(clientFlags({ ...healthy, sync: { error: "The website answered with error 500" } }, now)).toEqual(["import_error"]);
    expect(clientFlags({ ...healthy, sync: { overviews: [{ ...healthy.sync.overviews![0]!, found: 31 }] } }, now)).toEqual(["import_short"]);
    expect(clientFlags({ ...healthy, failedMessages7d: 2, agentsWithoutMailbox: 1 }, now)).toEqual(["messages_failed", "agents_without_mailbox"]);
    expect(clientFlags({ ...healthy, requests7d: 0, viewings7d: 0 }, now)).toEqual(["quiet"]);
  });

  it("gives a new office a week to install the widget and two to get going", () => {
    expect(clientFlags({ ...healthy, createdAt: days(5), widgetSeenAt: null, requests7d: 0, viewings7d: 0 }, now)).toEqual([]);
  });

  it("warns in the last week of the trial and once it is over", () => {
    expect(trialEndsAt(days(25)).toISOString()).toBe("2026-12-15T12:00:00.000Z");
    expect(clientFlags({ ...healthy, status: "trial", createdAt: days(25) }, now)).toEqual(["trial_ending"]);
    expect(clientFlags({ ...healthy, status: "trial", createdAt: days(31) }, now)).toEqual(["trial_over"]);
    expect(clientFlags({ ...healthy, status: "trial", createdAt: days(10) }, now)).toEqual([]);
  });

  it("leaves paused and stopped clients alone and asks for a website first", () => {
    expect(clientFlags({ ...healthy, status: "paused", widgetSeenAt: null }, now)).toEqual([]);
    expect(clientFlags({ ...healthy, status: "stopped", failedMessages7d: 3 }, now)).toEqual([]);
    expect(clientFlags({ ...healthy, websiteUrl: null, widgetSeenAt: null }, now)).toEqual(["no_website"]);
  });

  it("bills 49 euro per agent with a viewing this month", () => {
    expect(monthlyAmount(0)).toBe(0);
    expect(monthlyAmount(3)).toBe(147);
  });
});
