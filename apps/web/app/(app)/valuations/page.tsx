import Link from "next/link";
import { runTool, tools, type ValuationRequest } from "@viewing/core";
import { HousePlus } from "lucide-react";
import { EmptyState, PageHeader, Pill, StatusDot } from "@/components/ui";
import { getToolContext } from "@/lib/context";
import type { T } from "@/lib/i18n";
import { getT } from "@/lib/i18n/server";
import { propertyTypeLabel, sellPlansLabel, valuationStageMeta } from "@/lib/labels";

/** Valuation requests (the free valuation on the agency's website), apart from viewing requests (owner's request). */
export default async function ValuationsPage() {
  const t = await getT();
  const items = await runTool(tools.listValuations, await getToolContext(), {});

  return (
    <>
      <PageHeader crumbs={[{ label: t("Valuation requests") }]} />
      <div className="flex-1 overflow-auto">
        <p className="border-b border-line px-4 py-2.5 text-[12px] text-muted md:px-5">
          {t("Owners who asked for a free valuation on your website. Once they confirm their phone they see the estimate, and a message offering a valuation visit waits for your OK here.")}
        </p>
        {items.length === 0 ? (
          <EmptyState
            icon={<HousePlus className="size-5" />}
            title={t("No valuation requests yet")}
            description={t("When an owner asks for a free valuation on your website, it shows up here and the addresses you chose in Settings get an email.")}
          />
        ) : (
          <>
            <ul className="divide-y divide-line md:hidden">
              {items.map((v) => (
                <li key={v.id}>
                  <Link href={`/valuations/${v.id}`} className="block px-4 py-3 active:bg-hover">
                    <div className="flex items-center justify-between gap-2">
                      <span className="truncate font-medium">{v.firstName ?? v.phone}</span>
                      <StageLabel t={t} v={v} />
                    </div>
                    <div className="truncate text-[12px] text-muted">{place(v)}</div>
                    <div className="mt-0.5 flex flex-wrap gap-x-2 text-[12px] text-muted">
                      <span>{t(propertyTypeLabel[v.answers.propertyType]!)} · {v.answers.livingArea} m²</span>
                      {v.result && <span className="tabular-nums">{t.price(v.result.low)} – {t.price(v.result.high)}</span>}
                    </div>
                    <NeedsLine t={t} v={v} />
                  </Link>
                </li>
              ))}
            </ul>
            <table className="hidden w-full min-w-[860px] text-left md:table">
              <thead className="sticky top-0 bg-panel text-[12px] text-muted">
                <tr className="border-b border-line">
                  <th className="py-2 pr-3 pl-5 font-normal">{t("Owner")}</th>
                  <th className="px-3 font-normal">{t("Address")}</th>
                  <th className="px-3 font-normal">{t("Home type")}</th>
                  <th className="px-3 font-normal">{t("Online estimate")}</th>
                  <th className="px-3 font-normal">{t("Plans")}</th>
                  <th className="px-3 font-normal">{t("Status")}</th>
                  <th className="py-2 pr-5 pl-3 font-normal">{t("Came in")}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {items.map((v) => (
                  <tr key={v.id} className="hover:bg-hover">
                    <td className="py-2.5 pr-3 pl-5">
                      <Link href={`/valuations/${v.id}`} className="font-medium hover:underline">
                        {v.firstName ?? v.phone}
                      </Link>
                      <NeedsLine t={t} v={v} />
                    </td>
                    <td className="px-3 text-muted">{place(v)}</td>
                    <td className="px-3 whitespace-nowrap text-muted">
                      {t(propertyTypeLabel[v.answers.propertyType]!)} · {v.answers.livingArea} m²
                    </td>
                    <td className="px-3 whitespace-nowrap tabular-nums">{v.result ? `${t.price(v.result.low)} – ${t.price(v.result.high)}` : <span className="text-faint">—</span>}</td>
                    <td className="px-3 text-muted">{v.answers.plans ? t(sellPlansLabel[v.answers.plans]!) : "—"}</td>
                    <td className="px-3">
                      <StageLabel t={t} v={v} />
                    </td>
                    <td className="py-2 pr-5 pl-3 whitespace-nowrap text-muted">{t.relative(v.createdAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </>
        )}
      </div>
    </>
  );
}

const place = (v: Pick<ValuationRequest, "street" | "houseNumber" | "postcode" | "city">) =>
  `${[v.street, v.houseNumber].filter(Boolean).join(" ")}, ${v.postcode} ${v.city}`;

function StageLabel({ t, v }: { t: T; v: ValuationRequest }) {
  const meta = valuationStageMeta[v.stage];
  return (
    <span className="flex shrink-0 items-center gap-1.5 text-[12px] whitespace-nowrap">
      <StatusDot color={meta.color} />
      {v.stage === "visit_planned" && v.visit ? `${t.day(v.visit.startsAt)} · ${t.time(v.visit.startsAt)}` : t(meta.label)}
      {v.answers.plans === "sell_soon" && v.stage !== "unconfirmed" && <Pill className="ml-1">{t("Sell soon")}</Pill>}
    </span>
  );
}

/** One red line when a message to the owner waits for an OK. */
function NeedsLine({ t, v }: { t: T; v: ValuationRequest }) {
  if (!v.draft) return null;
  return <div className="mt-0.5 text-[12px] text-danger">{t("Message offering a visit waits for your OK")}</div>;
}
