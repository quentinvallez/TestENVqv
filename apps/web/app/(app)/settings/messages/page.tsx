import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { MAX_MESSAGE_TEXT, messageTail, runTool, tools, type CustomisableMessage } from "@viewing/core";
import { SettingsTabs } from "@/components/settings-tabs";
import { PageHeader, Panel, Pill } from "@/components/ui";
import { getSession, getToolContext } from "@/lib/context";
import { saveMessageTextAction } from "../../actions";
import { MessageTextEditor } from "./editor";
import { getT } from "@/lib/i18n/server";
import { msg } from "@/lib/i18n";

type Lang = "nl" | "fr" | "en" | "de";
const langs: Lang[] = ["nl", "fr", "en", "de"];

/** Each message the agency can word itself, in the order a client meets them. */
const kinds: Record<CustomisableMessage, { title: string; when: string }> = {
  viewing_request: {
    title: msg("Reply to a viewing request"),
    when: msg("When an Immoweb, Zimmo, Immovlan or Immoscoop lead or your website's contact form asks to visit. Free times and the booking link follow your text."),
  },
  booking_confirmation: {
    title: msg("Booking confirmation"),
    when: msg("When a client books a viewing. The time, place, agent and a link to move or cancel follow your text."),
  },
  reschedule_confirmation: {
    title: msg("New time confirmed"),
    when: msg("When a client moves their viewing with their link. The new time, place, agent and the link follow your text."),
  },
  cancelled_by_client: {
    title: msg("After a cancellation"),
    when: msg("When a client cancels with their link. Other free times and the booking link follow your text."),
  },
  reminder: {
    title: msg("Reminder the day before"),
    when: msg("The day before the viewing. The time, place, agent and a link to move or cancel follow your text."),
  },
  follow_up: {
    title: msg("Follow-up after the viewing"),
    when: msg("The day after the viewing."),
  },
  no_show: {
    title: msg("After a no-show"),
    when: msg("When the agent marks that the client didn't come. Free times and the booking link follow your text."),
  },
  nudge_invited: {
    title: msg("Booking reminder"),
    when: msg("When a client got the booking link but hasn't booked, 24 and 72 hours later. Free times and the booking link follow your text."),
  },
  nudge: {
    title: msg("Check-in"),
    when: msg("When a client hasn't answered for a while after their viewing."),
  },
};

const langCodes: Record<Lang, string> = { nl: "NL", fr: "FR", en: "EN", de: "DE" };

export default async function ClientMessagesPage({ searchParams }: { searchParams: Promise<{ m?: string }> }) {
  const t = await getT();
  const { isAdmin, agency, user } = await getSession();
  const data = await runTool(tools.getMessageTexts, await getToolContext(), {});
  const m = (await searchParams).m;
  const selected = data.keys.find((k) => k === m);

  return (
    <>
      <PageHeader
        crumbs={[{ label: t("Settings"), href: "/settings" }, ...(selected ? [{ label: t("Client messages"), href: "/settings/messages" }, { label: t(kinds[selected].title) }] : [{ label: t("Client messages") }])]}
      />
      <SettingsTabs active="messages" />
      <div className="flex-1 overflow-y-auto">
        <div className="mx-auto max-w-[760px] px-5 py-6 pb-24 md:pb-6">
          {selected ? (
            <>
              <Link href="/settings/messages" className="mb-3 inline-flex items-center gap-1 text-muted hover:text-fg">
                <ChevronLeft className="size-4" />
                {t("All client messages")}
              </Link>
              <h1 className="text-[18px] font-semibold tracking-tight">{t(kinds[selected].title)}</h1>
              <p className="mt-1 text-muted">{t(kinds[selected].when)}</p>
              <div className="mt-5">
                <MessageTextEditor
                  key={selected}
                  own={data.own[selected]}
                  defaults={data.defaults[selected]}
                  tails={Object.fromEntries(
                    langs.map((l) => [l, messageTail(selected, l, { address: "Kerkstraat 12, 9000 Gent", agentName: user.name || agency.name, agencyName: agency.name, link: "https://app.unbird.be/…" })]),
                  ) as Record<Lang, string>}
                  agencyLang={data.language}
                  agent={user.name || agency.name}
                  max={MAX_MESSAGE_TEXT}
                  canEdit={isAdmin}
                  save={saveMessageTextAction.bind(null, selected)}
                />
              </div>
            </>
          ) : (
            <>
              <h1 className="text-[18px] font-semibold tracking-tight">{t("Client messages")}</h1>
              <p className="mt-1 text-muted">
                {t("The messages clients get from us on your behalf, from your agent's own mailbox. Write them in your own words, or keep ours. Each client gets the text in their own language; a language you leave empty uses our text.")}
              </p>
              {!isAdmin && <Panel className="mt-4 px-4 py-3 text-muted">{t("Only the agency's admins can change these texts.")}</Panel>}
              <Panel className="mt-5 divide-y divide-line">
                {data.keys.map((key) => {
                  const own = langs.filter((l) => data.own[key][l]);
                  return (
                    <Link key={key} href={`/settings/messages?m=${key}`} className="flex items-center gap-3 px-4 py-3 transition-colors hover:bg-hover">
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-medium">{t(kinds[key].title)}</span>
                          {own.length ? (
                            <Pill className="border-line-strong text-fg">
                              {t("Your text")} · {own.map((l) => langCodes[l]).join(" ")}
                            </Pill>
                          ) : (
                            <Pill>{t("Our text")}</Pill>
                          )}
                        </div>
                        <p className="mt-0.5 text-[12px] text-muted">{t(kinds[key].when)}</p>
                      </div>
                      <ChevronRight className="size-4 shrink-0 text-faint" />
                    </Link>
                  );
                })}
              </Panel>
            </>
          )}
        </div>
      </div>
    </>
  );
}
