import { and, desc, eq, inArray, like, ne, schema, sql } from "@viewing/db";
import type { ValuationAnswers } from "@viewing/db/schema";
import { randomInt } from "node:crypto";
import { z } from "zod";
import { recordEvent } from "../events";
import { draftValuationFollowUp } from "../planner/agent";
import { alertValuationRequest, MAX_VALUATION_ALERT_ADDRESSES } from "../planner/valuation-alerts";
import { valuationStage, type ValuationStage } from "../planner/valuation-requests";
import { defineTool, type ToolContext } from "../tool";

const { valuations, contacts, leads, listings, agents, appointments, conversations, proposals, agencySettings } = schema;

const answersSchema = z.object({
  propertyType: z.enum(["house", "apartment", "villa"]),
  livingArea: z.coerce.number().int().min(15).max(2000),
  plotArea: z.coerce.number().int().min(0).max(100000).optional(),
  bedrooms: z.coerce.number().int().min(0).max(20),
  bathrooms: z.coerce.number().int().min(0).max(10),
  yearBuilt: z.coerce.number().int().min(1700).max(2100).optional(),
  condition: z.enum(["to_renovate", "good", "renovated", "new"]),
  epcLabel: z.enum(["A+", "A", "B", "C", "D", "E", "F"]).optional(),
  kitchen: z.enum(["basic", "standard", "high_end"]).optional(),
  extras: z.array(z.enum(["garage", "garden", "terrace", "pool", "solar"])).default([]),
  plans: z.enum(["sell_soon", "sell_later", "curious"]).optional(),
}) satisfies z.ZodType<ValuationAnswers>;

/** The agent working closest to the address: most listings in that postcode area, else the first active agent. */
async function agentFor(ctx: ToolContext, postcode: string) {
  const [local] = await ctx.db
    .select({ id: agents.id, n: sql<number>`count(${listings.id})::int` })
    .from(agents)
    .leftJoin(listings, and(eq(listings.agentId, agents.id), like(listings.postcode, `${postcode.slice(0, 2)}%`)))
    .where(and(eq(agents.agencyId, ctx.agencyId), eq(agents.active, true)))
    .groupBy(agents.id)
    .orderBy(desc(sql`count(${listings.id})`))
    .limit(1);
  return local?.id ?? null;
}

const normalisePhone = (phone: string) => {
  const digits = phone.replace(/[^\d+]/g, "");
  return digits.startsWith("0") ? `+32${digits.slice(1)}` : digits.startsWith("+") ? digits : `+${digits}`;
};

/** WhatsApp verification goes live once the business number is connected; until then the code is shown on screen (demo). */
export function verificationMethod(): "whatsapp" | "demo" {
  return process.env.WHATSAPP_VERIFY_NUMBER ? "whatsapp" : "demo";
}

export const requestValuation = defineTool({
  name: "valuations_request",
  description: "Start a free valuation request (a visit by the agent) from the website widget. Returns a token and how the owner verifies their phone; the request reaches the agency only after verification. No amount is ever computed.",
  mutates: true,
  input: z.object({
    street: z.string().trim().min(2).max(120),
    houseNumber: z.string().trim().max(20).optional(),
    postcode: z.string().trim().regex(/^\d{4}$/),
    city: z.string().trim().min(2).max(80),
    answers: answersSchema,
    firstName: z.string().trim().min(1).max(80),
    email: z.string().trim().toLowerCase().email().optional(),
    phone: z.string().trim().min(8).max(20),
    language: z.enum(["nl", "fr", "en", "de"]).default("en"),
    consent: z.literal(true),
  }),
  run: async (ctx, input) => {
    const method = verificationMethod();
    const [valuation] = await ctx.db
      .insert(valuations)
      .values({
        agencyId: ctx.agencyId,
        street: input.street,
        houseNumber: input.houseNumber,
        postcode: input.postcode,
        city: input.city,
        answers: input.answers,
        firstName: input.firstName,
        email: input.email,
        phone: normalisePhone(input.phone),
        language: input.language,
        verificationCode: String(randomInt(100000, 1000000)),
        verificationMethod: method,
        agentId: await agentFor(ctx, input.postcode),
      })
      .returning();
    await recordEvent(ctx, { type: "valuation.requested", subjectType: "valuation", subjectId: valuation!.id, data: { postcode: input.postcode } });
    const whatsappNumber = process.env.WHATSAPP_VERIFY_NUMBER?.replace(/\D/g, "");
    return {
      token: valuation!.token,
      method,
      // WhatsApp: the owner sends this prefilled message from their own phone, which proves the number.
      whatsappLink: whatsappNumber ? `https://wa.me/${whatsappNumber}?text=${encodeURIComponent(`Code ${valuation!.verificationCode}`)}` : null,
      demoCode: method === "demo" ? valuation!.verificationCode : null,
    };
  },
});

/** Marks the phone verified, creates the seller lead, the planner's draft offering a visit and the agency's email. */
async function completeValuation(ctx: ToolContext, valuation: typeof valuations.$inferSelect, useAi = true) {
  let [contact] = await ctx.db.select().from(contacts).where(and(eq(contacts.agencyId, ctx.agencyId), eq(contacts.phone, valuation.phone)));
  contact ??= (
    await ctx.db
      .insert(contacts)
      .values({ agencyId: ctx.agencyId, firstName: valuation.firstName, email: valuation.email, phone: valuation.phone, language: valuation.language, whatsappOptIn: true })
      .returning()
  )[0]!;
  const temperature = valuation.answers.plans === "sell_soon" ? "hot" : valuation.answers.plans === "sell_later" ? "warm" : "cold";
  const [lead] = await ctx.db
    .insert(leads)
    .values({
      agencyId: ctx.agencyId,
      contactId: contact.id,
      agentId: valuation.agentId,
      source: "valuation",
      intent: "sell",
      stage: "new",
      message: `Valuation requested for ${valuation.street} ${valuation.houseNumber ?? ""}, ${valuation.postcode} ${valuation.city}`.replace(/\s+,/, ","),
      qualification: {
        answers: [{ id: "plans", question: "Plans to sell", answer: { sell_soon: "Within 6 months", sell_later: "Later", curious: "Just curious" }[valuation.answers.plans ?? "curious"] }],
        temperature,
      },
    })
    .returning();
  await ctx.db
    .update(valuations)
    .set({ verifiedAt: new Date(), contactId: contact.id, leadId: lead!.id })
    .where(eq(valuations.id, valuation.id));
  await recordEvent(ctx, { type: "valuation.completed", subjectType: "valuation", subjectId: valuation.id, data: { postcode: valuation.postcode } });
  await draftValuationFollowUp({ ...ctx, actor: { type: "agent", id: "planner" } }, valuation.id, { useAi });
  await alertValuationRequest(ctx, valuation.id);
}

export const verifyValuation = defineTool({
  name: "valuations_verify",
  description: "Confirm the owner's phone with the code, then hand the seller lead to the planner and alert the agency.",
  mutates: true,
  input: z.object({ token: z.string(), code: z.string().trim(), useAi: z.boolean().default(true) }),
  run: async (ctx, input) => {
    const [valuation] = await ctx.db.select().from(valuations).where(and(eq(valuations.agencyId, ctx.agencyId), eq(valuations.token, input.token)));
    if (!valuation) throw new Error("Valuation not found");
    if (valuation.verifiedAt) return { verified: true };
    if (valuation.verificationCode !== input.code.replace(/\D/g, "")) return { verified: false };
    await completeValuation(ctx, valuation, input.useAi);
    return { verified: true };
  },
});

/** WhatsApp verification: an incoming "Code 123456" from the same number completes a pending valuation. */
export async function verifyFromWhatsApp(ctx: ToolContext, phone: string, body: string) {
  const code = body.match(/\b(\d{6})\b/)?.[1];
  if (!code) return null;
  const [valuation] = await ctx.db
    .select()
    .from(valuations)
    .where(and(eq(valuations.agencyId, ctx.agencyId), eq(valuations.phone, normalisePhone(phone)), eq(valuations.verificationCode, code)));
  if (!valuation || valuation.verifiedAt) return null;
  await completeValuation(ctx, valuation);
  return { verified: true };
}

export const getValuation = defineTool({
  name: "valuations_get",
  description: "A valuation request with the agent who would do the visit.",
  mutates: false,
  input: z.object({ token: z.string() }),
  run: async (ctx, input) => {
    return (
      (await ctx.db.query.valuations.findFirst({
        where: and(eq(valuations.agencyId, ctx.agencyId), eq(valuations.token, input.token)),
        with: { agent: true },
      })) ?? null
    );
  },
});

export type ValuationRequest = typeof valuations.$inferSelect & {
  stage: ValuationStage;
  agent: { id: string; name: string } | null;
  visit: { id: string; startsAt: Date; status: string; agentName: string | null } | null;
  /** The message offering a valuation visit, while it waits for an OK. */
  draft: { id: string; summary: string; conversationId: string } | null;
};

/** Valuations with what happened since: the visit, the drafted message, the derived stage. */
async function withProgress(ctx: ToolContext, rows: (typeof valuations.$inferSelect)[], now = new Date()): Promise<ValuationRequest[]> {
  const leadIds = rows.map((v) => v.leadId).filter((id): id is string => Boolean(id));
  const agentIds = [...new Set(rows.map((v) => v.agentId).filter((id): id is string => Boolean(id)))];
  const [agentRows, visits, drafts] = await Promise.all([
    agentIds.length ? ctx.db.select({ id: agents.id, name: agents.name }).from(agents).where(and(eq(agents.agencyId, ctx.agencyId), inArray(agents.id, agentIds))) : [],
    leadIds.length
      ? ctx.db.query.appointments.findMany({
          where: and(eq(appointments.agencyId, ctx.agencyId), inArray(appointments.leadId, leadIds), eq(appointments.type, "valuation"), ne(appointments.status, "cancelled")),
          columns: { id: true, leadId: true, startsAt: true, status: true },
          with: { agent: { columns: { name: true } } },
          orderBy: desc(appointments.startsAt),
        })
      : [],
    leadIds.length
      ? ctx.db
          .select({ id: proposals.id, summary: proposals.summary, conversationId: conversations.id, leadId: conversations.leadId })
          .from(proposals)
          .innerJoin(conversations, eq(conversations.id, proposals.conversationId))
          .where(and(eq(proposals.agencyId, ctx.agencyId), eq(proposals.status, "pending"), inArray(conversations.leadId, leadIds)))
          .orderBy(desc(proposals.createdAt))
      : [],
  ]);
  return rows.map((v) => {
    const visit = visits.find((a) => a.leadId === v.leadId) ?? null;
    const draft = drafts.find((d) => d.leadId === v.leadId) ?? null;
    const agent = agentRows.find((a) => a.id === v.agentId) ?? null;
    return {
      ...v,
      stage: valuationStage({ verifiedAt: v.verifiedAt, visit }, now),
      agent,
      visit: visit && { id: visit.id, startsAt: visit.startsAt, status: visit.status, agentName: visit.agent?.name ?? null },
      draft: draft && { id: draft.id, summary: draft.summary, conversationId: draft.conversationId },
    };
  });
}

export const listValuations = defineTool({
  name: "valuations_list",
  description: "Valuation requests from the website (the free valuation), newest first, confirmed or not, with their visit and stage.",
  mutates: false,
  input: z.object({ limit: z.number().int().min(1).max(500).default(200) }),
  run: async (ctx, input) =>
    withProgress(ctx, await ctx.db.select().from(valuations).where(eq(valuations.agencyId, ctx.agencyId)).orderBy(desc(valuations.createdAt)).limit(input.limit)),
});

export const getValuationRequest = defineTool({
  name: "valuations_get_request",
  description: "One valuation request by id, with its visit, the drafted message and its stage.",
  mutates: false,
  input: z.object({ id: z.string() }),
  run: async (ctx, input) => {
    const rows = await ctx.db.select().from(valuations).where(and(eq(valuations.agencyId, ctx.agencyId), eq(valuations.id, input.id)));
    return (await withProgress(ctx, rows))[0] ?? null;
  },
});

export const getValuationAlertSettings = defineTool({
  name: "valuations_alert_settings",
  description: "Who gets an email about each new valuation request: the addresses chosen in Settings, else the agent of that area.",
  mutates: false,
  input: z.object({}),
  run: async (ctx) => {
    const [row] = await ctx.db.select({ channels: agencySettings.channels }).from(agencySettings).where(eq(agencySettings.agencyId, ctx.agencyId));
    return { addresses: row?.channels.valuationAlertAddresses ?? [], max: MAX_VALUATION_ALERT_ADDRESSES };
  },
});

export const setValuationAlertAddresses = defineTool({
  name: "valuations_set_alert_addresses",
  description: "Set the email addresses that get an email about each new valuation request. Empty: the agent of that area gets it.",
  mutates: true,
  input: z.object({ addresses: z.array(z.string().trim().toLowerCase().email()).max(MAX_VALUATION_ALERT_ADDRESSES) }),
  run: async (ctx, input) => {
    const addresses = [...new Set(input.addresses)];
    const [row] = await ctx.db.select({ channels: agencySettings.channels }).from(agencySettings).where(eq(agencySettings.agencyId, ctx.agencyId));
    const { valuationAlertAddresses: _old, ...rest } = row?.channels ?? {};
    const channels = addresses.length ? { ...rest, valuationAlertAddresses: addresses } : rest;
    await ctx.db.insert(agencySettings).values({ agencyId: ctx.agencyId, channels }).onConflictDoUpdate({ target: agencySettings.agencyId, set: { channels } });
    await recordEvent(ctx, { type: "settings.valuation_alerts_updated", subjectType: "agency", subjectId: ctx.agencyId, data: { count: addresses.length } });
    return { addresses };
  },
});
