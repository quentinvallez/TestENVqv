import { describe, expect, it } from "vitest";
import { featureOn } from "./features";

describe("features rolled out per office", () => {
  const early = { key: "new_thing", rollout: "early" as const };
  it("follows the office's release group unless the office has its own switch", () => {
    expect(featureOn(early, { releaseGroup: "early", features: {} })).toBe(true);
    expect(featureOn(early, { releaseGroup: "standard", features: {} })).toBe(false);
    expect(featureOn(early, null)).toBe(false);
    expect(featureOn(early, { releaseGroup: "standard", features: { new_thing: true } })).toBe(true);
    expect(featureOn(early, { releaseGroup: "early", features: { new_thing: false } })).toBe(false);
  });
  it("is on for everyone at 'all' and for no one at 'off', except an office's own switch", () => {
    expect(featureOn({ key: "a", rollout: "all" }, null)).toBe(true);
    expect(featureOn({ key: "a", rollout: "all" }, { releaseGroup: "standard", features: { a: false } })).toBe(false);
    expect(featureOn({ key: "a", rollout: "off" }, { releaseGroup: "early", features: {} })).toBe(false);
    expect(featureOn({ key: "a", rollout: "off" }, { releaseGroup: "standard", features: { a: true } })).toBe(true);
  });
});
