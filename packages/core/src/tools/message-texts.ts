import { eq, schema } from "@viewing/db";
import type { MessageTexts } from "@viewing/db/schema";
import { z } from "zod";
import { recordEvent } from "../events";
import { toLang, type Lang } from "../planner/language";
import {
  customisableMessages,
  defaultMessageText,
  MAX_MESSAGE_TEXT,
  messagePlaceholders,
  unknownPlaceholders,
  type CustomisableMessage,
} from "../planner/message-texts";
import { defineTool, type ToolContext } from "../tool";

/*
 * The agency's own wording of routine client messages: the reply with times to
 * a viewing request, confirmations, the reminder, the follow-up after the
 * viewing, after a no-show and the check-ins. Empty = our text.
 */

const { agencySettings } = schema;
const langs = ["nl", "fr", "en", "de"] as const satisfies readonly Lang[];

/** The agency's own texts (empty when it uses ours everywhere). */
export async function agencyMessageTexts(ctx: ToolContext): Promise<MessageTexts> {
  const [row] = await ctx.db.select({ messageTexts: agencySettings.messageTexts }).from(agencySettings).where(eq(agencySettings.agencyId, ctx.agencyId));
  return row?.messageTexts ?? {};
}

const defaults = () =>
  Object.fromEntries(customisableMessages.map((key) => [key, Object.fromEntries(langs.map((l) => [l, defaultMessageText(key, l)]))])) as Record<
    CustomisableMessage,
    Record<Lang, string>
  >;

export const getMessageTexts = defineTool({
  name: "message_texts_get",
  description:
    "The routine client messages the agency can word itself (reply with times, confirmations, reminder, follow-up after the viewing, no-show, check-ins), with its own text per language where it wrote one and our default text otherwise.",
  mutates: false,
  input: z.object({}),
  run: async (ctx) => {
    const [own, [row]] = await Promise.all([
      agencyMessageTexts(ctx),
      ctx.db.select({ defaultLanguage: agencySettings.defaultLanguage }).from(agencySettings).where(eq(agencySettings.agencyId, ctx.agencyId)),
    ]);
    return {
      keys: customisableMessages,
      own: Object.fromEntries(customisableMessages.map((key) => [key, own[key] ?? {}])) as Record<CustomisableMessage, Partial<Record<Lang, string>>>,
      defaults: defaults(),
      placeholders: messagePlaceholders,
      language: toLang(row?.defaultLanguage ?? "nl"),
    };
  },
});

const text = z
  .string()
  .max(MAX_MESSAGE_TEXT)
  .transform((t) => t.replace(/\r\n/g, "\n").trim())
  .superRefine((t, issue) => {
    const unknown = unknownPlaceholders(t)[0];
    if (unknown !== undefined) issue.addIssue({ code: "custom", message: `Unknown placeholder {${unknown}}. Use {name}, {address} or {agent}.` });
  });

export const updateMessageTexts = defineTool({
  name: "message_texts_update",
  description:
    "Set the agency's own text for one routine client message, per language (nl, fr, en, de). A language left empty, or the same as our text, uses our text; texts: null goes back to our text in every language. {name}, {address} and {agent} are filled in per client; times, the link and the signature are added below on their own.",
  mutates: true,
  input: z.object({
    key: z.enum(customisableMessages),
    texts: z.object({ nl: text.optional(), fr: text.optional(), en: text.optional(), de: text.optional() }).nullable(),
  }),
  run: async (ctx, input) => {
    const [row] = await ctx.db.select({ messageTexts: agencySettings.messageTexts }).from(agencySettings).where(eq(agencySettings.agencyId, ctx.agencyId));
    const texts: MessageTexts = { ...row?.messageTexts };
    // Only what differs from our text is kept, so a later change of ours still reaches agencies that left it as it was.
    const own = Object.fromEntries(
      langs.flatMap((l) => {
        const t = input.texts?.[l];
        return t && t !== defaultMessageText(input.key, l) ? [[l, t]] : [];
      }),
    ) as Partial<Record<Lang, string>>;
    if (Object.keys(own).length) texts[input.key] = own;
    else delete texts[input.key];
    await ctx.db
      .insert(agencySettings)
      .values({ agencyId: ctx.agencyId, messageTexts: texts })
      .onConflictDoUpdate({ target: agencySettings.agencyId, set: { messageTexts: texts } });
    await recordEvent(ctx, {
      type: "settings.message_text_updated",
      subjectType: "agency",
      subjectId: ctx.agencyId,
      data: { key: input.key, languages: Object.keys(own) },
    });
    return { key: input.key, own };
  },
});
