import Link from "next/link";
import { PRICE_PER_AGENT, runTool, tools } from "@viewing/core";
import { Briefcase } from "lucide-react";
import { PlatformTabs } from "@/components/platform-tabs";
import { EmptyState, PageHeader, Panel, Stat, StatusDot } from "@/components/ui";
import { getPlatformContext } from "@/lib/context";
import { getT } from "@/lib/i18n/server";
import { flagLabels, host, statusLabels } from "./labels";

/** The client back office (Unbird team only): every client agency, its bill this month and what needs a look. */
export default async function ClientsPage() {
  const t = await getT();
  const { clients, totals, month } = await runTool(tools.listClients, await getPlatformContext(), {});
  const now = new Date();
  // Clients needing a look first, then by name; our own workspace last.
  const sorted = [...clients].sort((a, b) => Number(a.isPlatform) - Number(b.isPlatform) || Number(!a.flags.length) - Number(!b.flags.length) || a.name.localeCompare(b.name));
  const euro = (n: number) => new Intl.NumberFormat("nl-BE", { style: "currency", currency: "EUR", maximumFractionDigits: 0 }).format(n);
  const monthName = new Intl.DateTimeFormat(t.locale, { timeZone: "Europe/Brussels", month: "long" }).format(month);
  const imported = (c: (typeof clients)[number]) =>
    c.import.error ? t("Fails") : c.import.found == null ? "—" : c.import.stated != null ? `${c.import.found} / ${c.import.stated}` : String(c.import.found);
  const widget = (c: (typeof clients)[number]) => (c.widgetSeenAt ? t.relative(c.widgetSeenAt, now) : t("Never"));

  return (
    <>
      <PageHeader crumbs={[{ label: t("Clients") }]} />
      <PlatformTabs active="clients" />
      <div className="flex-1 overflow-y-auto">
        <div className="mx-auto max-w-[1100px] px-4 py-6 md:px-5">
          <h1 className="text-[18px] font-semibold tracking-tight">{t("Our clients")}</h1>
          <p className="mt-1 max-w-2xl text-muted">
            {t("Only the Unbird team sees this. An agent counts for the bill once they have a viewing in the month: {price} per agent.", { price: euro(PRICE_PER_AGENT) })}
          </p>

          <div className="mt-5 grid grid-cols-2 gap-2 md:grid-cols-4">
            <Stat label={t("Clients")} value={totals.clients} hint={t("without stopped ones")} />
            <Stat label={t("Viewing agents in {month}", { month: monthName })} value={totals.activeViewingAgents} hint={t("pilots and paying clients")} />
            <Stat label={t("To bill in {month}", { month: monthName })} value={euro(totals.amount)} hint={t("paying clients")} />
            <Stat label={t("Need a look")} value={totals.flagged} />
          </div>

          {sorted.length === 0 ? (
            <div className="mt-6">
              <EmptyState icon={<Briefcase className="size-4" />} title={t("No clients yet")} description={t("Approved workspace requests become clients here.")} />
            </div>
          ) : (
            <>
              <ul className="mt-6 flex flex-col gap-2 md:hidden">
                {sorted.map((c) => (
                  <li key={c.id}>
                    <Link href={`/platform/${c.id}`}>
                      <Panel className="p-3">
                        <div className="flex items-center gap-2">
                          <StatusDot color={statusLabels[c.status].color} />
                          <span className="min-w-0 flex-1 truncate font-medium">{c.name}</span>
                          <span className="text-[12px] text-muted tabular-nums">{euro(c.amount)}</span>
                        </div>
                        <p className="mt-1 text-[12px] text-muted">
                          {c.isPlatform ? t("Our own workspace") : t(statusLabels[c.status].label)}
                          {c.websiteUrl ? ` · ${host(c.websiteUrl)}` : ""} · {t("{n} viewing agents", { n: c.activeViewingAgents })}
                        </p>
                        <p className="mt-1 text-[12px] text-muted">
                          {t("Widget seen")}: {widget(c)} · {t("Listings found")}: {imported(c)}
                        </p>
                        <p className="text-[12px] text-muted">
                          {t("Last 7 days")}: {t("{requests} requests · {viewings} viewings", { requests: c.requests7d, viewings: c.viewings7d })}
                        </p>
                        {c.flags.map((flag) => (
                          <p key={flag} className="mt-1 flex items-center gap-1.5 text-[12px] text-danger">
                            <StatusDot color="var(--danger)" className="size-1.5" />
                            {t(flagLabels[flag])}
                          </p>
                        ))}
                      </Panel>
                    </Link>
                  </li>
                ))}
              </ul>

              <Panel className="mt-6 hidden overflow-hidden md:block">
                <table className="hidden w-full md:table">
                  <thead className="border-b border-line text-left text-[12px] text-muted">
                    <tr>
                      <th className="px-3 py-2 font-normal">{t("Client")}</th>
                      <th className="px-3 py-2 text-right font-normal">{t("Viewing agents")}</th>
                      <th className="px-3 py-2 text-right font-normal">{t("This month")}</th>
                      <th className="px-3 py-2 font-normal">{t("Widget seen")}</th>
                      <th className="px-3 py-2 font-normal">{t("Listings found")}</th>
                      <th className="px-3 py-2 font-normal" title={t("Requests and viewings booked in the last 7 days")}>
                        {t("Last 7 days")}
                      </th>
                      <th className="px-3 py-2 font-normal">{t("Needs a look")}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {sorted.map((c) => (
                      <tr key={c.id} className="border-b border-line align-top last:border-0 hover:bg-hover">
                        <td className="px-3 py-2.5">
                          <Link href={`/platform/${c.id}`} className="font-medium hover:underline">
                            {c.name}
                          </Link>
                          <p className="flex items-center gap-1.5 text-[12px] text-muted">
                            <StatusDot color={statusLabels[c.status].color} className="size-1.5" />
                            {c.isPlatform ? t("Our own workspace") : t(statusLabels[c.status].label)}
                            {c.trialEndsAt ? ` · ${t("until {day}", { day: t.day(c.trialEndsAt) })}` : ""}
                            {c.websiteUrl ? ` · ${host(c.websiteUrl)}` : ""}
                          </p>
                        </td>
                        <td className="px-3 py-2.5 text-right tabular-nums">
                          {c.activeViewingAgents}
                          <span className="text-faint"> / {c.activeAgents}</span>
                        </td>
                        <td className="px-3 py-2.5 text-right tabular-nums">{euro(c.amount)}</td>
                        <td className="px-3 py-2.5 whitespace-nowrap text-muted">{widget(c)}</td>
                        <td className={c.import.error || c.import.short.length ? "px-3 py-2.5 text-danger" : "px-3 py-2.5 text-muted"}>{imported(c)}</td>
                        <td className="px-3 py-2.5 text-muted tabular-nums">
                          {t("{requests} requests · {viewings} viewings", { requests: c.requests7d, viewings: c.viewings7d })}
                        </td>
                        <td className="px-3 py-2.5">
                          {c.flags.length === 0 ? (
                            <span className="text-faint">—</span>
                          ) : (
                            c.flags.map((flag) => (
                              <p key={flag} className="flex items-center gap-1.5 text-[12px] text-danger">
                                <StatusDot color="var(--danger)" className="size-1.5" />
                                {t(flagLabels[flag])}
                              </p>
                            ))
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </Panel>
            </>
          )}
        </div>
      </div>
    </>
  );
}
