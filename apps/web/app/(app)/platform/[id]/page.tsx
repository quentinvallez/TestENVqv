import { Fragment } from "react";
import { notFound } from "next/navigation";
import { PlatformError, runTool, tools } from "@viewing/core";
import { Eye } from "lucide-react";
import { ActionForm } from "@/components/action-form";
import { Button, PageHeader, Panel, Pill, Stat, StatusDot } from "@/components/ui";
import { getPlatformContext } from "@/lib/context";
import { getT } from "@/lib/i18n/server";
import { msg } from "@/lib/i18n";
import {
  runImportAction,
  startLookAlongAction,
  updateAccountAction,
  updateClientSettingsAction,
  updateFeaturesAction,
  updateImportProfileAction,
} from "../actions";
import { flagLabels, host, statusLabels } from "../labels";

const sizeLabels = { small: msg("Small"), medium: msg("Medium"), large: msg("Large") } as const;
const automationLabels = {
  reminders: msg("Reminders the day before"),
  followUps: msg("Follow-up after a viewing"),
  noShows: msg("New times after a no-show"),
  nudges: msg("Check-ins with quiet leads"),
  agentAlerts: msg("Email the agent for each booking"),
} as const;

const field = "h-8 rounded-md border border-line bg-panel px-2 text-[13px]";
const area = "min-h-[84px] w-full rounded-md border border-line bg-panel px-2 py-1.5 font-mono text-[12px]";

function Section({ title, description, children }: { title: string; description?: string; children: React.ReactNode }) {
  return (
    <section className="mt-8">
      <h2 className="text-[14px] font-semibold">{title}</h2>
      {description && <p className="mt-0.5 max-w-2xl text-[12px] text-muted">{description}</p>}
      <div className="mt-3">{children}</div>
    </section>
  );
}

/** One client agency for the Unbird team: what needs a look, its account, team, website import and settings. */
export default async function ClientPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const t = await getT();
  const ctx = await getPlatformContext();
  const client = await runTool(tools.getClient, ctx, { agencyId: id }).catch((error) => {
    if (error instanceof PlatformError) notFound();
    throw error;
  });
  const now = new Date();
  const euro = (n: number) => new Intl.NumberFormat("nl-BE", { style: "currency", currency: "EUR", maximumFractionDigits: 0 }).format(n);
  const status = statusLabels[client.status];
  const on = (key: keyof typeof automationLabels) => client.settings.automations[key] !== false;

  return (
    <>
      <PageHeader
        crumbs={[{ label: t("Clients"), href: "/platform" }, { label: client.name }]}
        actions={
          !client.isPlatform && (
            <form action={startLookAlongAction.bind(null, client.id)}>
              <Button size="sm" title={t("Open their back office read-only, to help them. They see in their activity that Unbird looked along.")}>
                <Eye className="size-3.5" />
                {t("Look along")}
              </Button>
            </form>
          )
        }
      />
      <div className="flex-1 overflow-y-auto">
        <div className="mx-auto max-w-[960px] px-4 pt-6 pb-16 md:px-5">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-[18px] font-semibold tracking-tight">{client.name}</h1>
            <Pill>
              <StatusDot color={status.color} className="size-1.5" />
              {client.isPlatform ? t("Our own workspace") : t(status.label)}
            </Pill>
            {client.releaseGroup === "early" && <Pill>{t("Early updates")}</Pill>}
          </div>
          <p className="mt-1 text-muted">
            {t("Client since {day}", { day: t.day(client.createdAt) })}
            {client.trialEndsAt ? ` · ${t("trial until {day}", { day: t.day(client.trialEndsAt) })}` : ""}
            {client.websiteUrl && (
              <>
                {" · "}
                <a href={client.websiteUrl} target="_blank" rel="noreferrer" className="underline-offset-2 hover:underline">
                  {host(client.websiteUrl)}
                </a>
              </>
            )}
          </p>

          {client.flags.length > 0 && (
            <Panel className="mt-4 px-4 py-3">
              {client.flags.map((flag) => (
                <p key={flag} className="flex items-center gap-2 py-0.5 text-danger">
                  <StatusDot color="var(--danger)" />
                  {t(flagLabels[flag])}
                </p>
              ))}
            </Panel>
          )}

          <div className="mt-4 grid grid-cols-2 gap-2 md:grid-cols-4">
            <Stat label={t("Viewing agents this month")} value={client.activeViewingAgents} hint={t("of {n} active agents", { n: client.activeAgents })} />
            <Stat label={t("This month")} value={euro(client.amount)} hint={client.status === "paying" ? t("to bill") : t("not billed: {status}", { status: t(status.label).toLowerCase() })} />
            <Stat label={t("Requests, last 7 days")} value={client.requests7d} />
            <Stat label={t("Viewings booked, last 7 days")} value={client.viewings7d} />
          </div>

          <Section title={t("Account")} description={t("Only for us: the agency never sees its status, notes or release group.")}>
            <Panel className="p-4">
              <ActionForm action={updateAccountAction.bind(null, client.id)} submit={t("Save")}>
                <div className="flex flex-wrap gap-4">
                  <label className="flex flex-col gap-1 text-[12px] text-muted">
                    {t("Status")}
                    <select name="status" defaultValue={client.status} className={field}>
                      {Object.entries(statusLabels).map(([value, s]) => (
                        <option key={value} value={value}>
                          {t(s.label)}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="flex flex-col gap-1 text-[12px] text-muted">
                    {t("Updates")}
                    <select name="releaseGroup" defaultValue={client.releaseGroup} className={field}>
                      <option value="standard">{t("Standard: new features once they are ready for everyone")}</option>
                      <option value="early">{t("Early: new features first, to try them out")}</option>
                    </select>
                  </label>
                </div>
                <label className="flex flex-col gap-1 text-[12px] text-muted">
                  {t("Notes")}
                  <textarea name="notes" defaultValue={client.notes ?? ""} className={`${area} font-sans text-[13px]`} placeholder={t("Agreements, contact person, what they asked for…")} />
                </label>
              </ActionForm>
            </Panel>
          </Section>

          <Section
            title={t("Features")}
            description={t("New features go out office by office: first to offices on early updates, then to everyone. Here you turn one on or off for this office only.")}
          >
            <Panel className="p-4">
              {client.featureStates.length === 0 ? (
                <p className="text-muted">{t("No feature is being rolled out right now. New ones show up here.")}</p>
              ) : (
                <ActionForm action={updateFeaturesAction.bind(null, client.id)} submit={t("Save")}>
                  {client.featureStates.map((f) => (
                    <div key={f.key} className="flex flex-wrap items-center justify-between gap-2 border-b border-line pb-3 last:border-0">
                      <div className="min-w-0">
                        <p className="font-medium">
                          {t(f.label)} <StatusDot color={f.on ? "var(--success)" : "var(--line-strong)"} className="ml-1 size-1.5" />
                        </p>
                        <p className="text-[12px] text-muted">{t(f.description)}</p>
                      </div>
                      <select name={`feature:${f.key}`} defaultValue={f.own === null ? "group" : f.own ? "on" : "off"} className={field}>
                        <option value="group">{t("As its group")}</option>
                        <option value="on">{t("On for this office")}</option>
                        <option value="off">{t("Off for this office")}</option>
                      </select>
                    </div>
                  ))}
                </ActionForm>
              )}
            </Panel>
          </Section>

          <Section title={t("Agents and logins")}>
            <ul className="flex flex-col gap-2 md:hidden">
              {client.agents.map((a) => (
                <li key={a.id}>
                  <Panel className="p-3">
                    <p className="font-medium">
                      {a.name} {!a.active && <span className="text-[12px] font-normal text-faint">· {t("inactive")}</span>}
                    </p>
                    <p className="text-[12px] text-muted">
                      {a.login === "member" ? t("Login: {role}", { role: a.role ?? "" }) : a.login === "invited" ? t("Invited") : t("No login")} ·{" "}
                      {a.mailbox ?? t("No mailbox")} · {a.calendar ? t("Calendar connected") : t("No calendar")}
                    </p>
                    <p className="text-[12px] text-muted">{t("{n} viewings this month", { n: a.viewingsThisMonth })}</p>
                  </Panel>
                </li>
              ))}
            </ul>
            <Panel className="hidden overflow-hidden md:block">
              <table className="hidden w-full md:table">
                <thead className="border-b border-line text-left text-[12px] text-muted">
                  <tr>
                    <th className="px-3 py-2 font-normal">{t("Agent")}</th>
                    <th className="px-3 py-2 font-normal">{t("Login")}</th>
                    <th className="px-3 py-2 font-normal">{t("Mailbox")}</th>
                    <th className="px-3 py-2 font-normal">{t("Calendar")}</th>
                    <th className="px-3 py-2 text-right font-normal">{t("Viewings this month")}</th>
                  </tr>
                </thead>
                <tbody>
                  {client.agents.map((a) => (
                    <tr key={a.id} className="border-b border-line last:border-0">
                      <td className="px-3 py-2">
                        {a.name}
                        {!a.active && <span className="text-[12px] text-faint"> · {t("inactive")}</span>}
                        {a.email && <p className="text-[12px] text-muted">{a.email}</p>}
                      </td>
                      <td className="px-3 py-2 text-muted">{a.login === "member" ? a.role : a.login === "invited" ? t("Invited") : "—"}</td>
                      <td className="px-3 py-2 text-muted">{a.mailbox ?? <span className="text-danger">{t("Not connected")}</span>}</td>
                      <td className="px-3 py-2">
                        <StatusDot color={a.calendar ? "var(--success)" : "var(--line-strong)"} />
                      </td>
                      <td className="px-3 py-2 text-right tabular-nums">{a.viewingsThisMonth}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </Panel>
            <p className="mt-2 text-[12px] text-muted">
              {t("Logins")}: {client.logins.map((l) => `${l.name} (${l.role})`).join(", ") || "—"}
              {client.officeMailboxes.length > 0 && ` · ${t("Office mailbox")}: ${client.officeMailboxes.map((m) => m.email).join(", ")}`}
            </p>
          </Section>

          <Section title={t("Website and import")}>
            <Panel className="p-4">
              <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 text-[13px]">
                <dt className="text-muted">{t("Widget seen")}</dt>
                <dd>
                  {client.widgetSeenAt ? (
                    <>
                      {t.relative(client.widgetSeenAt, now)}
                      {client.widgetSeenUrl && <span className="ml-1 break-all text-[12px] text-muted">{client.widgetSeenUrl}</span>}
                    </>
                  ) : (
                    t("Never")
                  )}
                </dd>
                <dt className="text-muted">{t("Built with")}</dt>
                <dd>{client.settings.siteBuilder ?? "—"}</dd>
                <dt className="text-muted">{t("Listings found")}</dt>
                <dd>
                  {client.import.found ?? "—"}
                  {client.import.stated != null && <span className="text-muted"> {t("of {n} the site shows", { n: client.import.stated })}</span>}
                  {client.import.searching && <span className="text-muted"> · {t("search still going")}</span>}
                </dd>
                <dt className="text-muted">{t("Last import")}</dt>
                <dd>{client.import.lastRunAt ? t.relative(client.import.lastRunAt, now) : "—"}</dd>
                {client.import.error && (
                  <>
                    <dt className="text-muted">{t("Error")}</dt>
                    <dd className="text-danger">{client.import.error}</dd>
                  </>
                )}
                {client.import.short.map((o) => (
                  <Fragment key={o.url}>
                    <dt className="text-muted">{t("Falls short")}</dt>
                    <dd className="text-danger">
                      <span className="break-all">{o.url}</span> · {t("{found} of {stated}", { found: o.found, stated: o.stated ?? 0 })}
                    </dd>
                  </Fragment>
                ))}
              </dl>
              {client.websiteUrl && (
                <div className="mt-4 flex flex-wrap gap-4 border-t border-line pt-4">
                  <ActionForm action={runImportAction.bind(null, client.id, false)} submit={t("Run the import now")} variant="secondary" />
                  <ActionForm action={runImportAction.bind(null, client.id, true)} submit={t("Search the whole site again")} variant="secondary" />
                </div>
              )}
            </Panel>

            <Panel className="mt-3 p-4">
              <h3 className="font-medium">{t("Import profile")}</h3>
              <p className="mt-0.5 mb-3 text-[12px] text-muted">
                {t("Our own fixes for this website, on top of the general rules: no release needed. Counts from the next search of the site.")}
              </p>
              <ActionForm action={updateImportProfileAction.bind(null, client.id)} submit={t("Save")}>
                <label className="flex flex-col gap-1 text-[12px] text-muted">
                  {t("Extra overview pages to search, one address per line")}
                  <textarea name="overviews" defaultValue={(client.importProfile.overviews ?? []).join("\n")} className={area} placeholder="https://www.agency.be/nl/te-huur" />
                </label>
                <label className="flex flex-col gap-1 text-[12px] text-muted">
                  {t("Never take pages whose address contains, one per line")}
                  <textarea name="skip" defaultValue={(client.importProfile.skip ?? []).join("\n")} className={area} placeholder="/verkocht" />
                </label>
                <label className="flex items-center gap-2">
                  <input type="checkbox" name="browser" defaultChecked={client.importProfile.browser ?? false} />
                  {t("Always read the overview pages with a browser too")}
                </label>
              </ActionForm>
            </Panel>
          </Section>

          <Section title={t("Their settings")} description={t("Changed in their name: they see it in their settings, and it is logged on both sides.")}>
            <Panel className="p-4">
              <ActionForm action={updateClientSettingsAction.bind(null, client.id)} submit={t("Save")}>
                <div className="flex flex-wrap gap-4">
                  <label className="flex flex-col gap-1 text-[12px] text-muted">
                    {t("Widget size")}
                    <select name="size" defaultValue={client.settings.size} className={field}>
                      {Object.entries(sizeLabels).map(([value, label]) => (
                        <option key={value} value={value}>
                          {t(label)}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="flex flex-col gap-1 text-[12px] text-muted">
                    {t("Colour")}
                    <input name="brandColor" defaultValue={client.settings.brandColor ?? ""} placeholder="#1e3a31" className={`${field} w-32 font-mono`} />
                  </label>
                </div>
                <div className="grid gap-1.5 md:grid-cols-2">
                  <label className="flex items-center gap-2">
                    <input type="checkbox" name="bookingLauncher" defaultChecked={client.settings.bookingLauncher} />
                    {t("Floating booking button on listing pages")}
                  </label>
                  <label className="flex items-center gap-2">
                    <input type="checkbox" name="valuationLauncher" defaultChecked={client.settings.valuationLauncher} />
                    {t("Floating valuation button")}
                  </label>
                  {(Object.keys(automationLabels) as (keyof typeof automationLabels)[]).map((key) => (
                    <label key={key} className="flex items-center gap-2">
                      <input type="checkbox" name={key} defaultChecked={on(key)} />
                      {t(automationLabels[key])}
                    </label>
                  ))}
                </div>
              </ActionForm>
            </Panel>
          </Section>

          <Section title={t("Recent activity")}>
            <Panel className="divide-y divide-line">
              {client.recent.length === 0 ? (
                <p className="px-4 py-3 text-muted">{t("Nothing yet.")}</p>
              ) : (
                client.recent.map((e) => (
                  <div key={e.id} className="flex items-center justify-between gap-3 px-4 py-1.5 text-[12px]">
                    <code className="min-w-0 truncate">{e.type}</code>
                    <span className="shrink-0 text-muted">{t.relative(e.createdAt, now)}</span>
                  </div>
                ))
              )}
            </Panel>
          </Section>
        </div>
      </div>
    </>
  );
}
