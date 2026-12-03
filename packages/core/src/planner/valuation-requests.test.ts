import { describe, expect, it } from "vitest";
import { valuationStage } from "./valuation-requests";

const now = new Date("2026-12-03T12:00:00Z");
const day = 24 * 3600 * 1000;

describe("valuationStage", () => {
  it("is unconfirmed until the phone is confirmed", () => {
    expect(valuationStage({ verifiedAt: null, visit: null }, now)).toBe("unconfirmed");
  });
  it("is new once confirmed without a visit", () => {
    expect(valuationStage({ verifiedAt: now, visit: null }, now)).toBe("new");
  });
  it("has a visit planned when one is coming", () => {
    expect(valuationStage({ verifiedAt: now, visit: { startsAt: new Date(now.getTime() + day), status: "confirmed" } }, now)).toBe("visit_planned");
  });
  it("is visited once the visit took place", () => {
    expect(valuationStage({ verifiedAt: now, visit: { startsAt: new Date(now.getTime() - day), status: "confirmed" } }, now)).toBe("visited");
    expect(valuationStage({ verifiedAt: now, visit: { startsAt: new Date(now.getTime() - day), status: "completed" } }, now)).toBe("visited");
  });
  it("goes back to new after a no-show", () => {
    expect(valuationStage({ verifiedAt: now, visit: { startsAt: new Date(now.getTime() - day), status: "no_show" } }, now)).toBe("new");
  });
});
