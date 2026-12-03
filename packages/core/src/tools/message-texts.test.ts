import { and, db, eq, newId, schema } from "@viewing/db";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { runAutomations } from "../automations/jobs";
import { defaultMessageText, fillMessageText, messageBody, messageTail, unknownPlaceholders } from "../planner/message-texts";
import { templates } from "../planner/language";
import { tools } from "../registry";
import { runTool, type ToolContext } from "../tool";

const HOUR = 3600 * 1000;
const DAY = 24 * HOUR;
const vars = { name: "An", address: "Kerkstraat 12, Gent", agentName: "Sofie Claes" };

describe("message texts", () => {
  it("fills in the client's details", () => {
    expect(fillMessageText("Dag {name},\n\nBedankt voor je bezoek aan {address}. Groeten van {agent}!", vars)).toBe(
      "Dag An,\n\nBedankt voor je bezoek aan Kerkstraat 12, Gent. Groeten van Sofie Claes!",
    );
  });

  it("drops an unknown first name with the space before it", () => {
    expect(fillMessageText("Beste {name},\nWelkom.", { ...vars, name: "" })).toBe("Beste,\nWelkom.");
  });

  it("finds placeholders we can't fill in", () => {
    expect(unknownPlaceholders("Dag {naam}, zie {address} {}")).toEqual(["naam", ""]);
    expect(unknownPlaceholders("Dag {name}, {agent} ziet je in {address}")).toEqual([]);
  });

  it("uses our text for a language the agency left empty, and for messages it can't change", () => {
    const own = { follow_up: { nl: "Hoi {name}, hoe was {address}?" } };
    expect(messageBody(own, "follow_up", "nl", vars)).toBe("Hoi An, hoe was Kerkstraat 12, Gent?");
    expect(messageBody(own, "follow_up", "fr", vars)).toBe(templates.follow_up!.fr(vars));
    expect(messageBody({ question: { nl: "Eigen" } }, "question", "nl", vars)).toBe(templates.question!.nl(vars));
  });

  it("shows our default with the placeholders", () => {
    expect(defaultMessageText("follow_up", "en")).toBe("Dear {name},\n\nThank you for viewing {address}. How did you find it? If you have questions, would like a second viewing or are considering an offer, just let me know.");
    expect(fillMessageText(defaultMessageText("reminder", "nl"), vars)).toBe(templates.reminder!.nl(vars));
  });

  it("previews what follows the text", () => {
    const sample = { address: "Kerkstraat 12, Gent", agentName: "Sofie Claes", agencyName: "Immo Test", link: "https://x" };
    expect(messageTail("follow_up", "nl", sample)).toBe("Met vriendelijke groeten,\nSofie Claes\nImmo Test");
    expect(messageTail("reminder", "en", sample)).toContain("Change your viewing: https://x");
    expect(messageTail("no_show", "fr", sample)).toContain("Choisissez votre moment: https://x");
  });
});

// Runs against a real Postgres (DATABASE_URL); skipped when none is configured.
describe.skipIf(!process.env.DATABASE_URL)("agency's own message texts", () => {
  const agencyId = newId("org");
  const otherId = newId("org");
  const ctx: ToolContext = { db, agencyId, actor: { type: "system", id: null } };
  const otherCtx: ToolContext = { db, agencyId: otherId, actor: { type: "system", id: null } };

  beforeAll(async () => {
    for (const id of [agencyId, otherId]) await db.insert(schema.organization).values({ id, name: "Test agency", slug: id, createdAt: new Date() });
    await runTool(tools.seedDemoData, ctx, {});
  });

  afterAll(async () => {
    for (const id of [agencyId, otherId]) await db.delete(schema.organization).where(eq(schema.organization.id, id));
  });

  it("starts with our texts", async () => {
    const got = await runTool(tools.getMessageTexts, ctx, {});
    expect(got.own.follow_up).toEqual({});
    expect(got.defaults.follow_up.nl).toContain("{address}");
  });

  it("keeps only what differs from our text, per agency, and goes back to ours", async () => {
    const saved = await runTool(tools.updateMessageTexts, ctx, {
      key: "follow_up",
      texts: { nl: "  Dag {name}, hoe vond je {address}?  ", fr: defaultMessageText("follow_up", "fr"), en: "" },
    });
    expect(saved.own).toEqual({ nl: "Dag {name}, hoe vond je {address}?" });
    expect((await runTool(tools.getMessageTexts, ctx, {})).own.follow_up).toEqual({ nl: "Dag {name}, hoe vond je {address}?" });
    expect((await runTool(tools.getMessageTexts, otherCtx, {})).own.follow_up).toEqual({});

    await expect(runTool(tools.updateMessageTexts, ctx, { key: "follow_up", texts: { nl: "Dag {naam}" } })).rejects.toThrow();
    await expect(runTool(tools.updateMessageTexts, ctx, { key: "question" as "follow_up", texts: { nl: "x" } })).rejects.toThrow();

    await runTool(tools.updateMessageTexts, ctx, { key: "follow_up", texts: null });
    expect((await runTool(tools.getMessageTexts, ctx, {})).own.follow_up).toEqual({});
  });

  it("sends the follow-up and the reminder in the agency's own words, in the client's language", async () => {
    await runTool(tools.updateMessageTexts, ctx, { key: "follow_up", texts: { nl: "Dag {name}, hoe vond je {address}? Groetjes, {agent}." } });
    await runTool(tools.updateMessageTexts, ctx, { key: "reminder", texts: { fr: "Coucou {name}, à demain !" } });
    const [listing] = await db.select().from(schema.listings).where(and(eq(schema.listings.agencyId, agencyId), eq(schema.listings.status, "active")));
    const [agent] = await db.select().from(schema.agents).where(eq(schema.agents.id, listing!.agentId!));

    const book = async (firstName: string, language: "nl" | "fr" | "en" | "de", startsAt: Date) => {
      const [contact] = await db.insert(schema.contacts).values({ agencyId, firstName, email: `${firstName.toLowerCase()}@example.com`, language }).returning();
      const [apt] = await db
        .insert(schema.appointments)
        .values({ agencyId, agentId: agent!.id, listingId: listing!.id, contactId: contact!.id, startsAt, endsAt: new Date(startsAt.getTime() + HOUR / 2), createdAt: new Date(Date.now() - 3 * DAY) })
        .returning();
      return apt!;
    };
    const nl = await book("Lien", "nl", new Date(Date.now() - 2 * DAY));
    const en = await book("Tom", "en", new Date(Date.now() - 2 * DAY));
    const fr = await book("Chloé", "fr", new Date(Date.now() + 20 * HOUR));
    await runAutomations(ctx, new Date(), { useAi: false });

    const bodyFor = async (contactId: string, kind: string) => {
      const rows = await db
        .select({ body: schema.messages.body, metadata: schema.messages.metadata })
        .from(schema.messages)
        .innerJoin(schema.conversations, eq(schema.conversations.id, schema.messages.conversationId))
        .where(and(eq(schema.messages.agencyId, agencyId), eq(schema.messages.direction, "outbound"), eq(schema.conversations.contactId, contactId)));
      return rows.find((r) => (r.metadata as { kind?: string }).kind === kind)?.body ?? "";
    };
    const street = listing!.street ?? "";
    expect(await bodyFor(nl.contactId!, "follow_up")).toMatch(new RegExp(`^Dag Lien, hoe vond je .*${street}.*\\? Groetjes, ${agent!.name}\\.\\n\\nMet vriendelijke groeten`));
    expect(await bodyFor(en.contactId!, "follow_up")).toMatch(/^Dear Tom,\n\nThank you for viewing/);
    expect(await bodyFor(fr.contactId!, "reminder")).toMatch(/^Coucou Chloé, à demain !\n\nQuand:/);
  });
});
