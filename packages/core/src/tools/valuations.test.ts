import { and, db, eq, newId, schema } from "@viewing/db";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { tools } from "../registry";
import { runTool, type ToolContext } from "../tool";

// Runs against a real Postgres (DATABASE_URL); skipped when none is configured.
describe.skipIf(!process.env.DATABASE_URL)("valuations", () => {
  const agencyId = newId("org");
  const ctx: ToolContext = { db, agencyId, actor: { type: "system", id: null } };
  const client: ToolContext = { ...ctx, actor: { type: "contact", id: null } };
  const answers = { propertyType: "house" as const, livingArea: 160, bedrooms: 3, bathrooms: 1, condition: "good" as const, epcLabel: "D" as const, extras: [], plans: "sell_soon" as const };
  const request = (postcode: string, phone: string) =>
    runTool(tools.requestValuation, client, { street: "Teststraat", houseNumber: "1", postcode, city: "Testdorp", firstName: "Ann", phone, language: "nl", consent: true, answers });

  beforeAll(async () => {
    await db.insert(schema.organization).values({ id: agencyId, name: "Test agency", slug: agencyId, createdAt: new Date() });
    await runTool(tools.seedDemoData, ctx, {});
  });

  afterAll(async () => {
    await db.delete(schema.organization).where(eq(schema.organization.id, agencyId));
  });

  it("does nothing before the phone is verified", async () => {
    const started = await request("2600", "0470 11 11 11");
    expect(started.method).toBe("demo");
    const wrong = await runTool(tools.verifyValuation, client, { token: started.token, code: "000000", useAi: false });
    expect(wrong.verified).toBe(false);
    const saved = await runTool(tools.getValuation, ctx, { token: started.token });
    expect(saved?.verifiedAt).toBeNull();
    expect(saved?.leadId).toBeNull();
  });

  it("creates a seller lead and a draft with visit times, never an amount", async () => {
    const started = await request("2600", "0470 22 22 22");
    const done = await runTool(tools.verifyValuation, client, { token: started.token, code: started.demoCode!, useAi: false });
    expect(done).toEqual({ verified: true });

    const saved = await runTool(tools.getValuation, ctx, { token: started.token });
    const [lead] = await db.select().from(schema.leads).where(eq(schema.leads.id, saved!.leadId!));
    expect(lead).toMatchObject({ intent: "sell", source: "valuation", stage: "new" });

    const { items } = await runTool(tools.listInbox, ctx, { folder: "sellers" });
    const conversation = items.find((c) => c.contact?.phone === "+32470222222")!;
    expect(conversation.priority).toBe("high");
    const full = await runTool(tools.getConversation, ctx, { conversationId: conversation.id });
    expect(String(full!.draft!.input.body)).toContain("gratis schatting");
    expect(String(full!.draft!.input.body)).not.toContain("€");
    expect(full!.draft!.input.offeredSlots).toHaveLength(3);

    // Its own page, not the viewing requests board; the chosen addresses (none here: the area's agent) get an email.
    const listed = (await runTool(tools.listValuations, ctx, {})).find((v) => v.id === saved!.id)!;
    expect(listed).toMatchObject({ stage: "new", draft: { conversationId: conversation.id } });
    const board = await runTool(tools.listRequests, ctx, {});
    expect(board.items.some((i) => i.conversationId === conversation.id)).toBe(false);
    const [alerted] = await db.select().from(schema.events).where(and(eq(schema.events.agencyId, agencyId), eq(schema.events.type, "valuation.alerted"), eq(schema.events.subjectId, saved!.id)));
    expect(alerted?.data).toMatchObject({ recipients: 1, chosen: false });

    // The owner books a one-hour visit from their page.
    const { slots } = await runTool(tools.availableSlots, ctx, { agentId: saved!.agentId!, minutes: 60 });
    const visit = await runTool(tools.bookValuationVisit, client, { valuationToken: started.token, startsAt: slots[0]!.start });
    const [appointment] = await db.select().from(schema.appointments).where(and(eq(schema.appointments.id, visit.appointmentId)));
    expect(appointment!.type).toBe("valuation");
    expect(appointment!.endsAt.getTime() - appointment!.startsAt.getTime()).toBe(60 * 60 * 1000);
    expect((await runTool(tools.getValuationRequest, ctx, { id: saved!.id }))!.stage).toBe("visit_planned");
  });

  it("emails the addresses the agency chose", async () => {
    await runTool(tools.setValuationAlertAddresses, ctx, { addresses: ["Info@agency.be", "sales@agency.be", "info@agency.be"] });
    expect((await runTool(tools.getValuationAlertSettings, ctx, {})).addresses).toEqual(["info@agency.be", "sales@agency.be"]);
    const started = await request("2600", "0470 44 44 44");
    const unconfirmed = await runTool(tools.getValuationRequest, ctx, { id: (await runTool(tools.getValuation, ctx, { token: started.token }))!.id });
    expect(unconfirmed!.stage).toBe("unconfirmed");
    await runTool(tools.verifyValuation, client, { token: started.token, code: started.demoCode!, useAi: false });
    const [alerted] = await db.select().from(schema.events).where(and(eq(schema.events.agencyId, agencyId), eq(schema.events.type, "valuation.alerted"), eq(schema.events.subjectId, unconfirmed!.id)));
    expect(alerted?.data).toMatchObject({ recipients: 2, chosen: true });
    await runTool(tools.setValuationAlertAddresses, ctx, { addresses: [] });
    expect((await runTool(tools.getValuationAlertSettings, ctx, {})).addresses).toEqual([]);
  });
});
