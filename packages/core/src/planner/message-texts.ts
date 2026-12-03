import type { MessageTexts } from "@viewing/db/schema";
import { composeMessage, detailLabels, formatSlot, linkLabels, signature, templates, type Lang } from "./language";

/*
 * The routine client messages an agency may word itself (Settings → Client
 * messages). Only the opening text is theirs: offered times, the confirmed
 * time and place, the link and the signature are still added below it by
 * composeMessage. A language left empty keeps our text in that language, so a
 * client always reads their own language.
 */

export const customisableMessages = [
  "viewing_request",
  "booking_confirmation",
  "reschedule_confirmation",
  "cancelled_by_client",
  "reminder",
  "follow_up",
  "no_show",
  "nudge_invited",
  "nudge",
] as const;

export type CustomisableMessage = (typeof customisableMessages)[number];

export const MAX_MESSAGE_TEXT = 2000;

/** The words an agency can put in its text, filled in for each client. */
export const messagePlaceholders = ["name", "address", "agent"] as const;

type Vars = { name: string; address: string; agentName: string };

export function isCustomisable(key: string): key is CustomisableMessage {
  return (customisableMessages as readonly string[]).includes(key);
}

/** Our own text for this message, with the placeholders instead of a client's details. */
export function defaultMessageText(key: CustomisableMessage, lang: Lang) {
  return templates[key]![lang]({ name: "{name}", address: "{address}", agentName: "{agent}" });
}

/** Placeholders in a text that we don't know ("{naam}"), so a typo doesn't reach a client. */
export function unknownPlaceholders(text: string) {
  return [...text.matchAll(/\{([^{}\s]*)\}/g)].map((m) => m[1]!).filter((p) => !(messagePlaceholders as readonly string[]).includes(p));
}

/** An agency's text with the client's details filled in. */
export function fillMessageText(text: string, vars: Vars) {
  const values: Record<string, string> = { name: vars.name, address: vars.address, agent: vars.agentName };
  // An unknown first name drops with the space before it: "Beste {name}," becomes "Beste,".
  return text.replace(/([ \t]*)\{(name|address|agent)\}/g, (_, space: string, key: string) => (values[key] ? space + values[key] : "")).trim();
}

/** The agency's own text for this message and language, or null when it uses ours. */
export function ownMessageText(texts: MessageTexts | null | undefined, key: string, lang: Lang) {
  if (!isCustomisable(key)) return null;
  const text = texts?.[key]?.[lang]?.trim();
  return text ? text : null;
}

/** The opening text of a routine message: the agency's own when it wrote one for this language, else ours. */
export function messageBody(texts: MessageTexts | null | undefined, key: string, lang: Lang, vars: Vars & { other?: string }) {
  const own = ownMessageText(texts, key, lang);
  return own ? fillMessageText(own, vars) : templates[key]![lang](vars);
}

const sampleTimes = [new Date("2027-03-02T09:00:00Z"), new Date("2027-03-03T16:30:00Z"), new Date("2027-03-06T10:00:00Z")];

/**
 * What follows the agency's text in a message of this kind, with sample details,
 * for the preview in Settings: times or the confirmed visit, the link and the signature.
 */
export function messageTail(key: CustomisableMessage, lang: Lang, sample: { address: string; agentName: string; agencyName: string; link: string }) {
  const confirmed = key === "booking_confirmation" || key === "reschedule_confirmation" || key === "reminder";
  const offersTimes = key === "viewing_request" || key === "cancelled_by_client" || key === "no_show" || key === "nudge_invited";
  return composeMessage({
    lang,
    body: "",
    slots: offersTimes ? sampleTimes : undefined,
    details: confirmed
      ? [
          { label: detailLabels.when[lang], value: formatSlot(sampleTimes[0]!, lang) },
          { label: detailLabels.where[lang], value: sample.address },
          { label: detailLabels.with[lang], value: sample.agentName },
        ]
      : undefined,
    link: confirmed ? { url: sample.link, label: linkLabels.change[lang] } : offersTimes ? { url: sample.link, label: linkLabels.book[lang] } : undefined,
    signature: signature(lang, sample.agentName, sample.agencyName),
  }).trim();
}
