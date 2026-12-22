import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { runTool, tools } from "@viewing/core";
import { publicContext, valuationAgency } from "@viewing/core/public";
import { MapPin } from "lucide-react";
import { BookingShell } from "@/components/booking/shell";
import { VisitBooker } from "@/components/valuation/visit-booker";
import { groupSlotsByDay } from "@/lib/slots";
import { valuationText } from "@/lib/valuation-i18n";
import { toWidgetLang } from "@/lib/widget-i18n";
import { bookVisitAction } from "../../valuation-actions";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Free valuation", robots: { index: false } };

/** The owner's page after confirming their phone: what they told us and free times for the agent's visit. No amount. */
export default async function ValuationVisitPage({ params, searchParams }: { params: Promise<{ token: string }>; searchParams: Promise<{ lang?: string }> }) {
  const { token } = await params;
  const agency = await valuationAgency(token);
  if (!agency) notFound();
  const ctx = publicContext(agency.agencyId);
  const valuation = await runTool(tools.getValuation, ctx, { token });
  if (!valuation?.verifiedAt) notFound(); // the page only exists once the phone is confirmed
  const lang = toWidgetLang((await searchParams).lang ?? valuation.language);
  const t = valuationText[lang];
  const slots = valuation.agentId ? (await runTool(tools.availableSlots, ctx, { agentId: valuation.agentId, days: 14, minutes: 60 })).slots : [];
  const address = `${[valuation.street, valuation.houseNumber].filter(Boolean).join(" ")}, ${valuation.postcode} ${valuation.city}`;

  return (
    <BookingShell agencyName={agency.agencyName} branding={agency.branding}>
      <div className="border-b border-line p-5">
        <div className="text-[12px] text-muted">{t.report.title}</div>
        <h1 className="mt-0.5 flex items-center gap-1.5 text-[17px] font-semibold tracking-tight">
          <MapPin className="size-4 shrink-0 text-muted" />
          {address}
        </h1>
        <p className="mt-0.5 text-muted">
          {t.types[valuation.answers.propertyType]} · {valuation.answers.livingArea} m² · {t.conditions[valuation.answers.condition]}
          {valuation.answers.epcLabel ? ` · EPC ${valuation.answers.epcLabel}` : ""}
        </p>
      </div>

      <div className="flex flex-col gap-6 p-5">
        {valuation.agent ? (
          <section>
            <h2 className="font-medium">{t.report.visitTitle}</h2>
            <p className="mb-3 text-muted">{t.report.visitText(valuation.agent.name)}</p>
            <VisitBooker days={groupSlotsByDay(slots, lang)} label={t.report.book} bookedText={t.report.booked("{when}")} action={bookVisitAction.bind(null, token, lang)} />
          </section>
        ) : (
          <p className="text-muted">{t.doneText(agency.agencyName)}</p>
        )}
      </div>
    </BookingShell>
  );
}
