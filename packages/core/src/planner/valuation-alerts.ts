import { and, eq, schema } from "@viewing/db";
import type { ValuationAnswers, ValuationResult } from "@viewing/db/schema";
import { emailAgent } from "../channels";
import { recordEvent } from "../events";
import type { ToolContext } from "../tool";
import { toLang, type Lang } from "./language";

/*
 * A new valuation request (the owner confirmed their phone, so the estimate is
 * shown) is emailed to the addresses the agency chose in Settings → Valuation
 * requests (`channels.valuationAlertAddresses`), else to the agent of that area.
 * Fixed text in the agency's language, no AI. Never fails the valuation itself.
 */

const { agencySettings, valuations, agents } = schema;

/** At most this many addresses get the email. */
export const MAX_VALUATION_ALERT_ADDRESSES = 10;

const words = {
  subject: { nl: "Nieuwe schattingsaanvraag", fr: "Nouvelle demande d'estimation", en: "New valuation request", de: "Neue Bewertungsanfrage" },
  intro: {
    nl: (who: string) => `${who} heeft via je website een gratis schatting van de woning gevraagd en het telefoonnummer bevestigd.`,
    fr: (who: string) => `${who} a demandé une estimation gratuite de son bien sur votre site et a confirmé son numéro de téléphone.`,
    en: (who: string) => `${who} asked for a free valuation of their home on your website and confirmed their phone number.`,
    de: (who: string) => `${who} hat auf Ihrer Website eine kostenlose Bewertung angefragt und die Telefonnummer bestätigt.`,
  },
  owner: { nl: "Eigenaar", fr: "Propriétaire", en: "Owner", de: "Eigentümer" },
  where: { nl: "Adres", fr: "Adresse", en: "Address", de: "Adresse" },
  home: { nl: "Woning", fr: "Bien", en: "Home", de: "Immobilie" },
  plans: { nl: "Verkoopplannen", fr: "Projet de vente", en: "Plans to sell", de: "Verkaufspläne" },
  estimate: { nl: "Online schatting", fr: "Estimation en ligne", en: "Online estimate", de: "Online-Bewertung" },
  noEstimate: {
    nl: "geen online schatting (te weinig marktgegevens)",
    fr: "pas d'estimation en ligne (trop peu de données de marché)",
    en: "no online estimate (not enough market data)",
    de: "keine Online-Bewertung (zu wenige Marktdaten)",
  },
  agent: { nl: "Makelaar in die buurt", fr: "Agent de la région", en: "Agent for that area", de: "Makler in der Gegend" },
  next: {
    nl: "In de app staat een bericht klaar dat een gratis schattingsbezoek aanbiedt, met vrije momenten. Het vertrekt na jullie OK.",
    fr: "Dans l'application, un message proposant une visite d'estimation gratuite avec des créneaux libres attend votre accord.",
    en: "In the app, a message offering a free valuation visit with free times is ready. It goes out after your OK.",
    de: "In der App wartet eine Nachricht mit einem kostenlosen Bewertungsbesuch und freien Terminen auf Ihre Freigabe.",
  },
  open: { nl: "Bekijk de aanvraag", fr: "Voir la demande", en: "Open the request", de: "Anfrage öffnen" },
  footer: {
    nl: "Automatisch bericht. Wie dit krijgt, kies je in Instellingen → Schattingsaanvragen.",
    fr: "Message automatique. Choisissez qui le reçoit dans Paramètres → Demandes d'estimation.",
    en: "Automatic message. Choose who gets it in Settings → Valuation requests.",
    de: "Automatische Nachricht. Empfänger wählen unter Einstellungen → Bewertungsanfragen.",
  },
  someone: { nl: "Een eigenaar", fr: "Un propriétaire", en: "An owner", de: "Ein Eigentümer" },
};

const types: Record<ValuationAnswers["propertyType"], Record<Lang, string>> = {
  house: { nl: "Huis", fr: "Maison", en: "House", de: "Haus" },
  apartment: { nl: "Appartement", fr: "Appartement", en: "Apartment", de: "Wohnung" },
  villa: { nl: "Villa", fr: "Villa", en: "Villa", de: "Villa" },
};
const conditions: Record<ValuationAnswers["condition"], Record<Lang, string>> = {
  to_renovate: { nl: "te renoveren", fr: "à rénover", en: "to renovate", de: "renovierungsbedürftig" },
  good: { nl: "goede staat", fr: "bon état", en: "good condition", de: "guter Zustand" },
  renovated: { nl: "gerenoveerd", fr: "rénové", en: "renovated", de: "renoviert" },
  new: { nl: "nieuwbouw", fr: "neuf", en: "new build", de: "Neubau" },
};
const plansText: Record<NonNullable<ValuationAnswers["plans"]>, Record<Lang, string>> = {
  sell_soon: { nl: "binnen 6 maanden verkopen", fr: "vendre dans les 6 mois", en: "selling within 6 months", de: "Verkauf in 6 Monaten" },
  sell_later: { nl: "later verkopen", fr: "vendre plus tard", en: "selling later", de: "später verkaufen" },
  curious: { nl: "gewoon nieuwsgierig", fr: "simple curiosité", en: "just curious", de: "nur neugierig" },
};
const extrasText: Record<ValuationAnswers["extras"][number], Record<Lang, string>> = {
  garage: { nl: "garage", fr: "garage", en: "garage", de: "Garage" },
  garden: { nl: "tuin", fr: "jardin", en: "garden", de: "Garten" },
  terrace: { nl: "terras", fr: "terrasse", en: "terrace", de: "Terrasse" },
  pool: { nl: "zwembad", fr: "piscine", en: "pool", de: "Pool" },
  solar: { nl: "zonnepanelen", fr: "panneaux solaires", en: "solar panels", de: "Solaranlage" },
};
const rooms = {
  bedrooms: { nl: "slaapkamers", fr: "chambres", en: "bedrooms", de: "Schlafzimmer" },
  bathrooms: { nl: "badkamers", fr: "salles de bain", en: "bathrooms", de: "Bäder" },
  plot: { nl: "grond", fr: "terrain", en: "plot", de: "Grundstück" },
  built: { nl: "bouwjaar", fr: "construit en", en: "built", de: "Baujahr" },
};

const euro = (n: number) => new Intl.NumberFormat("nl-BE", { style: "currency", currency: "EUR", maximumFractionDigits: 0 }).format(n);

/** One line describing the home, e.g. "Huis · 160 m² · grond 450 m² · 3 slaapkamers · …". Pure. */
export function describeHome(a: ValuationAnswers, lang: Lang) {
  return [
    types[a.propertyType][lang],
    `${a.livingArea} m²`,
    a.plotArea ? `${rooms.plot[lang]} ${a.plotArea} m²` : null,
    `${a.bedrooms} ${rooms.bedrooms[lang]}`,
    `${a.bathrooms} ${rooms.bathrooms[lang]}`,
    a.yearBuilt ? `${rooms.built[lang]} ${a.yearBuilt}` : null,
    conditions[a.condition][lang],
    a.epcLabel ? `EPC ${a.epcLabel}` : null,
    ...a.extras.map((e) => extrasText[e][lang]),
  ]
    .filter(Boolean)
    .join(" · ");
}

/** The email about a new valuation request, in the agency's language. Pure, for tests. */
export function valuationAlertText(input: {
  lang: Lang;
  owner: { name: string | null; email: string | null; phone: string };
  place: string;
  answers: ValuationAnswers;
  result: Pick<ValuationResult, "low" | "high"> | null;
  agentName: string | null;
  link: string;
}) {
  const { lang, owner } = input;
  const subject = `${words.subject[lang]}: ${input.place}`;
  const text = [
    words.intro[lang](owner.name || words.someone[lang]),
    [
      `${words.owner[lang]}: ${[owner.name, owner.phone, owner.email].filter(Boolean).join(" · ")}`,
      `${words.where[lang]}: ${input.place}`,
      `${words.home[lang]}: ${describeHome(input.answers, lang)}`,
      input.answers.plans && `${words.plans[lang]}: ${plansText[input.answers.plans][lang]}`,
      `${words.estimate[lang]}: ${input.result ? `${euro(input.result.low)} – ${euro(input.result.high)}` : words.noEstimate[lang]}`,
      input.agentName && `${words.agent[lang]}: ${input.agentName}`,
    ]
      .filter(Boolean)
      .join("\n"),
    words.next[lang],
    `${words.open[lang]}: ${input.link}`,
    words.footer[lang],
  ].join("\n\n");
  return { subject, text };
}

/** Emails the chosen addresses (else the area's agent) about a valuation whose phone was just confirmed. */
export async function alertValuationRequest(ctx: ToolContext, valuationId: string) {
  try {
    const [valuation] = await ctx.db.select().from(valuations).where(and(eq(valuations.agencyId, ctx.agencyId), eq(valuations.id, valuationId)));
    if (!valuation) return null;
    const [settings] = await ctx.db
      .select({ channels: agencySettings.channels, defaultLanguage: agencySettings.defaultLanguage })
      .from(agencySettings)
      .where(eq(agencySettings.agencyId, ctx.agencyId));
    const [agent] = valuation.agentId
      ? await ctx.db.select({ id: agents.id, name: agents.name, email: agents.email }).from(agents).where(and(eq(agents.agencyId, ctx.agencyId), eq(agents.id, valuation.agentId)))
      : [];
    const chosen = settings?.channels.valuationAlertAddresses ?? [];
    const recipients: { agentId: string | null; to?: string }[] = chosen.length ? chosen.map((to) => ({ agentId: null, to })) : agent?.email ? [{ agentId: agent.id }] : [];
    if (!recipients.length) return [];
    const { absoluteUrl } = await import("./agent");
    const { subject, text } = valuationAlertText({
      lang: toLang(settings?.defaultLanguage),
      owner: { name: valuation.firstName, email: valuation.email, phone: valuation.phone },
      place: [[valuation.street, valuation.houseNumber].filter(Boolean).join(" "), `${valuation.postcode} ${valuation.city}`].join(", "),
      answers: valuation.answers,
      result: valuation.result,
      agentName: agent?.name ?? null,
      link: absoluteUrl(`/valuations/${valuation.id}`),
    });
    const sent = [];
    for (const r of recipients) sent.push(await emailAgent(ctx, { ...r, subject, text }));
    await recordEvent(ctx, {
      type: "valuation.alerted",
      subjectType: "valuation",
      subjectId: valuation.id,
      data: { recipients: sent.length, delivery: sent.map((s) => s.delivery), chosen: chosen.length > 0 },
    });
    return sent;
  } catch (error) {
    console.error("Valuation alert failed", error);
    return null;
  }
}
