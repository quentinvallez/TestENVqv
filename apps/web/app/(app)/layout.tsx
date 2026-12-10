import { runTool, tools } from "@viewing/core";
import { CommandMenu } from "@/components/command-menu";
import { MobileTabBar } from "@/components/mobile-nav";
import { Sidebar } from "@/components/sidebar";
import { getSession, getToolContext } from "@/lib/context";
import { address } from "@/lib/format";
import { I18nProvider } from "@/lib/i18n/client";
import { getLang, getT } from "@/lib/i18n/server";
import { Eye } from "lucide-react";
import { Button } from "@/components/ui";
import { stopLookAlongAction } from "./platform/actions";
import { unbirdViewport } from "@/lib/unbird-brand";

export const viewport = unbirdViewport;

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const { user, agency, platformAdmin, lookAlong } = await getSession();
  const t = await getT();
  const ctx = await getToolContext();
  const lang = await getLang();
  const [listings, me] = await Promise.all([runTool(tools.listListings, ctx, {}), runTool(tools.getMyAgent, ctx, {})]);

  return (
    <I18nProvider lang={lang}>
    <div lang={lang} data-brand="unbird" className="flex h-dvh flex-col overflow-hidden md:flex-row">
      <Sidebar agencyName={agency.name} userName={user.name} myAgentId={me.agentId} platform={platformAdmin} />
      <main className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden bg-panel md:my-2 md:mr-2 md:rounded-2xl md:border md:border-line">
        {lookAlong && (
          <div className="flex shrink-0 items-center gap-3 border-b border-line bg-[color-mix(in_srgb,var(--warning)_12%,var(--panel))] px-4 py-2 text-[13px] md:rounded-t-2xl md:px-5">
            <Eye className="size-4 shrink-0 text-warning" />
            <span className="min-w-0 flex-1">{t.rich("You're looking along at <b>{agency}</b>, read-only: nothing can be changed.", { b: (c) => <b>{c}</b> }, { agency: lookAlong.name })}</span>
            <form action={stopLookAlongAction}>
              <Button size="sm">{t("Stop")}</Button>
            </form>
          </div>
        )}
        {children}
      </main>
      <MobileTabBar agencyName={agency.name} userName={user.name} myAgentId={me.agentId} platform={platformAdmin} />
      <CommandMenu
        listings={listings.map((l) => ({ id: l.id, label: `${l.reference} · ${address(l.street, l.houseNumber, l.city)}` }))}
      />
    </div>
    </I18nProvider>
  );
}
