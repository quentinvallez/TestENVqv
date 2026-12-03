import Link from "next/link";
import { notFound } from "next/navigation";
import { aiAvailable, runTool, tools, type ValuationRequest } from "@viewing/core";
import { ExternalLink, Mail, Phone, UserRound } from "lucide-react";
import { PageHeader, Panel, Pill, StatusDot } from "@/components/ui";
import { getToolContext } from "@/lib/context";
import { msg, type T } from "@/lib/i18n";
import { getT } from "@/lib/i18n/server";
import { homeConditionLabel, homeExtraLabel, kitchenLabel, propertyTypeLabel, sellPlansLabel, valuationStageMeta } from "@/lib/labels";
import { dismissDraftAction, redraftAction, sendDraftAction } from "../../requests/actions";
import { DraftComposer } from "../../requests/composer";

const confidenceLabel = { high: msg("High"), medium: msg("Medium"), low: msg("Low") };

export default async function ValuationRequestPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const ctx = await getToolContext();
  const t = await getT();
  const v = await runTool(tools.getValuationRequest, ctx, { id });
  if (!v) notFound();
  const conversation = v.draft ? await runTool(tools.getConversation, ctx, { conversationId: v.draft.conversationId }) : null;
  const draft = conversation?.draft && typeof conversation.draft.input.body === "string" ? conversation.draft : null;
  const name = v.firstName ?? t("Unknown");
  const where = `${[v.street, v.houseNumber].filter(Boolean).join(" ")}, ${v.postcode} ${v.city}`;
  const meta = valuationStageMeta[v.stage];
  const a = v.answers;
  const home: [string, string][] = [
    [t("Type"), t(propertyTypeLabel[a.propertyType]!)],
    [t("Living area"), `${a.livingArea} m²`],
    ...(a.plotArea ? [[t("Plot"), `${a.plotArea} m²`] as [string, string]] : []),
    [t("Bedrooms"), String(a.bedrooms)],
    [t("Bathrooms"), String(a.bathrooms)],
    ...(a.yearBuilt ? [[t("Year built"), String(a.yearBuilt)] as [string, string]] : []),
    [t("Condition"), t(homeConditionLabel[a.condition]!)],
    ...(a.epcLabel ? [["EPC", a.epcLabel] as [string, string]] : []),
    ...(a.kitchen ? [[t("Kitchen"), t(kitchenLabel[a.kitchen]!)] as [string, string]] : []),
    ...(a.extras.length ? [[t("Extras"), a.extras.map((e) => t(homeExtraLabel[e]!)).join(", ")] as [string, string]] : []),
    [t("Plans"), a.plans ? t(sellPlansLabel[a.plans]!) : "—"],
  ];

  return (
    <>
      <PageHeader crumbs={[{ label: t("Valuation requests"), href: "/valuations" }, { label: name }]} />
      <div className="flex-1 overflow-y-auto bg-canvas">
        <div className="mx-auto flex max-w-[760px] flex-col gap-4 px-4 py-5 md:px-5">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-[18px] font-semibold tracking-tight">{name}</h1>
              <Pill>
                <StatusDot color={meta.color} className="size-1.5" />
                {t(meta.label)}
              </Pill>
              {a.plans === "sell_soon" && <Pill>{t("Sell soon")}</Pill>}
            </div>
            <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-[12px] text-muted">
              <span>{where}</span>
              {v.agent && <span>{t("Agent: {name}", { name: v.agent.name })}</span>}
              <span>{t("Came in {when}", { when: t.relative(v.createdAt) })}</span>
            </div>
            <div className="mt-1 flex flex-wrap gap-x-3 text-[12px] text-muted">
              {v.email && <span className="break-all">{v.email}</span>}
              <span>{v.phone}</span>
            </div>
          </div>

          <Panel className="p-4">
            <NextStep t={t} v={v} firstName={name} />
            {draft && conversation && (
              <div className="mt-4">
                <DraftComposer
                  key={draft.id}
                  initialBody={draft.input.body as string}
                  slots={Array.isArray(draft.input.offeredSlots) ? (draft.input.offeredSlots as string[]).map((s) => t.dateTime(new Date(s))) : []}
                  generatedBy={draft.generatedBy}
                  kind={draft.kind}
                  channelLabel={conversation.route.ready ? conversation.route.via : conversation.channel === "whatsapp" ? "WhatsApp" : t("email")}
                  ready={conversation.route.ready}
                  send={sendDraftAction.bind(null, draft.id)}
                  dismiss={dismissDraftAction.bind(null, draft.id)}
                  redraft={redraftAction.bind(null, conversation.id)}
                  aiEnabled={aiAvailable()}
                />
              </div>
            )}
            <div className="mt-4 flex flex-wrap gap-2">
              <a href={`tel:${v.phone.replace(/\s/g, "")}`} className="inline-flex h-10 items-center gap-1.5 rounded-md border border-line bg-panel px-3 font-medium hover:bg-hover sm:h-8">
                <Phone className="size-3.5" />
                {t("Call")}
              </a>
              {v.email && (
                <a
                  href={`mailto:${v.email}?subject=${encodeURIComponent(where)}`}
                  className="inline-flex h-10 items-center gap-1.5 rounded-md border border-line bg-panel px-3 font-medium hover:bg-hover sm:h-8"
                >
                  <Mail className="size-3.5" />
                  {t("Email from my mailbox")}
                </a>
              )}
              {v.contactId && (
                <Link href={`/contacts/${v.contactId}`} className="inline-flex h-10 items-center gap-1.5 rounded-md border border-line bg-panel px-3 font-medium hover:bg-hover sm:h-8">
                  <UserRound className="size-3.5" />
                  {t("Contact page")}
                </Link>
              )}
            </div>
          </Panel>

          <Panel className="p-4">
            <h2 className="font-medium">{t("The home")}</h2>
            <dl className="mt-2 divide-y divide-line">
              {home.map(([label, value]) => (
                <div key={label} className="flex justify-between gap-4 py-2">
                  <dt className="text-muted">{label}</dt>
                  <dd className="text-right">{value}</dd>
                </div>
              ))}
            </dl>
          </Panel>

          <Panel className="p-4">
            <h2 className="font-medium">{t("Online estimate")}</h2>
            {v.result ? (
              <>
                <p className="mt-2 text-[18px] font-semibold tabular-nums">
                  {t.price(v.result.low)} – {t.price(v.result.high)}
                </p>
                <p className="mt-1 text-[12px] text-muted">
                  {t("Reliability: {level}", { level: t(confidenceLabel[v.result.confidence]) })}
                  {v.result.marketMedian &&
                    ` · ${t("Median in {place}: {price} ({n} sales)", { place: v.result.marketMedian.municipality, price: t.price(v.result.marketMedian.median), n: v.result.marketMedian.transactions })}`}
                </p>
                <p className="mt-2 text-[11px] text-faint">{t("Computed from Statbel prices and your own sales nearby, never by AI. The owner sees the same range.")}</p>
              </>
            ) : (
              <p className="mt-2 text-muted">
                {v.verifiedAt ? t("Not enough market data for an online estimate. The owner was told a visit gives the best answer.") : t("Shown to the owner once they confirm their phone.")}
              </p>
            )}
            {v.verifiedAt && (
              <a href={`/v/${v.token}`} target="_blank" rel="noreferrer" className="mt-3 inline-flex items-center gap-1 text-[12px] text-muted underline-offset-2 hover:text-fg hover:underline">
                <ExternalLink className="size-3.5" />
                {t("See what the owner sees")}
              </a>
            )}
          </Panel>
        </div>
      </div>
    </>
  );
}

function NextStep({ t, v, firstName }: { t: T; v: ValuationRequest; firstName: string }) {
  if (v.stage === "unconfirmed")
    return (
      <div>
        <p className="font-medium">{t("Phone not confirmed yet")}</p>
        <p className="mt-0.5 text-muted">
          {t("{name} filled in the form but didn't confirm their phone, so they haven't seen an estimate and we didn't write to them. Call if you like; the request is deleted after 30 days.", { name: firstName })}
        </p>
      </div>
    );
  if (v.draft)
    return (
      <div>
        <p className="font-medium text-danger">{t("Message offering a visit waits for your OK")}</p>
        <p className="mt-0.5 text-muted">{t("It thanks {name} and offers a free valuation visit at free times of the agent. Check it and send it.", { name: firstName })}</p>
      </div>
    );
  if (v.stage === "visit_planned" && v.visit)
    return (
      <div>
        <p className="font-medium">{t("Valuation visit {when}", { when: t.dateTime(v.visit.startsAt) })}</p>
        <p className="mt-0.5 text-muted">
          {v.visit.agentName ? `${t("With {name}.", { name: v.visit.agentName })} ` : ""}
          <Link href="/calendar" className="underline-offset-2 hover:underline">{t("See the calendar")}</Link>
        </p>
      </div>
    );
  if (v.stage === "visited" && v.visit)
    return (
      <div>
        <p className="font-medium">{t("Visited {when}", { when: t.dateTime(v.visit.startsAt) })}</p>
      </div>
    );
  return (
    <div>
      <p className="font-medium">{t("No visit planned yet")}</p>
      <p className="mt-0.5 text-muted">{t("{name} can book a valuation visit from their estimate page. Call them to plan one yourself.", { name: firstName })}</p>
    </div>
  );
}
