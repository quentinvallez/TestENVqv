"use client";

import { startTransition, useActionState, useState } from "react";
import { Plus, X } from "lucide-react";
import { Button } from "@/components/ui";
import { msg } from "@/lib/i18n";
import { useT } from "@/lib/i18n/client";
import type { ListingAvailabilityState } from "../../actions";

const order = [1, 2, 3, 4, 5, 6, 0];
const dayNames = [msg("Sunday"), msg("Monday"), msg("Tuesday"), msg("Wednesday"), msg("Thursday"), msg("Friday"), msg("Saturday")];
const hhmm = (minutes: number) => `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;
const field = "h-8 rounded-md border border-line bg-panel px-2 tabular-nums outline-none focus:border-line-strong";

/** The owner's or tenant's visiting times, filled in by the agency for them. Same fields as on the occupant's own link. */
export function ListingAvailabilityForm({
  windows,
  away,
  noticeHours,
  action,
}: {
  windows: { weekday: number; startMinute: number; endMinute: number }[];
  away: { from: string; to: string }[];
  noticeHours: number | null;
  action: (state: ListingAvailabilityState, form: FormData) => Promise<ListingAvailabilityState>;
}) {
  const t = useT();
  const [state, formAction, pending] = useActionState(action, undefined);
  const [periods, setPeriods] = useState(away);

  return (
    <form
      // Submitted by hand so React does not reset the fields to their initial values after saving.
      onSubmit={(e) => {
        e.preventDefault();
        const data = new FormData(e.currentTarget);
        startTransition(() => formAction(data));
      }}
      className="flex flex-col gap-4"
    >
      <div className="divide-y divide-line rounded-lg border border-line">
        {order.map((weekday) => {
          const w = windows.find((x) => x.weekday === weekday);
          return (
            <label key={weekday} className="flex flex-wrap items-center gap-x-3 gap-y-2 px-3 py-2">
              <input type="checkbox" name={`on-${weekday}`} defaultChecked={Boolean(w)} className="peer size-4" />
              <span className="w-24">{t(dayNames[weekday]!)}</span>
              <span className="flex items-center gap-2 text-muted peer-not-checked:opacity-40">
                <input type="time" name={`start-${weekday}`} defaultValue={hhmm(w?.startMinute ?? (weekday === 6 ? 600 : 1020))} step={900} className={field} />
                –
                <input type="time" name={`end-${weekday}`} defaultValue={hhmm(w?.endMinute ?? (weekday === 6 ? 780 : 1200))} step={900} className={field} />
              </span>
            </label>
          );
        })}
      </div>

      <label className="flex flex-col gap-1.5">
        <span className="text-[12px] font-medium text-muted">{t("Notice the occupants need")}</span>
        <select name="notice" defaultValue={noticeHours ?? 0} className={`${field} w-fit`}>
          {[0, 12, 24, 48, 72].map((h) => (
            <option key={h} value={h}>
              {h === 0 ? t("Usual (2 hours)") : h < 24 ? t("{n} hours", { n: h }) : h === 24 ? t("1 day") : t("{n} days", { n: h / 24 })}
            </option>
          ))}
        </select>
      </label>

      <div className="flex flex-col gap-2">
        <div>
          <div className="text-[12px] font-medium text-muted">{t("Away (no viewings)")}</div>
        </div>
        {periods.map((p, i) => (
          <div key={i} className="flex flex-wrap items-end gap-2">
            <label className="flex flex-col gap-1 text-[12px] text-muted">
              {t("From")}
              <input type="date" name="away-from" defaultValue={p.from} required className={field} />
            </label>
            <label className="flex flex-col gap-1 text-[12px] text-muted">
              {t("To")}
              <input type="date" name="away-to" defaultValue={p.to} required className={field} />
            </label>
            <Button type="button" size="md" variant="ghost" onClick={() => setPeriods((all) => all.filter((_, j) => j !== i))}>
              <X className="size-3.5" />
              {t("Remove")}
            </Button>
          </div>
        ))}
        <Button type="button" size="md" className="w-fit" onClick={() => setPeriods((all) => [...all, { from: "", to: "" }])}>
          <Plus className="size-3.5" />
          {t("Add a period away")}
        </Button>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <Button variant="primary" size="md" disabled={pending}>
          {pending ? t("Saving…") : t("Save visiting times")}
        </Button>
        {state?.saved && <span className="text-success">{t("Saved")}</span>}
        {state?.saved && state.madeOccupied && <span className="text-muted">{t("Only these times can be booked now: the listing is set to occupied.")}</span>}
        {state?.saved && !!state.conflicts && (
          <span className="text-muted">
            {state.conflicts === 1
              ? t("1 booked viewing no longer fits: a message asking the visitor to move waits for your OK.")
              : t("{n} booked viewings no longer fit: a message asking the visitors to move waits for your OK.", { n: state.conflicts })}
          </span>
        )}
        {state?.error && <span className="text-danger">{t("Could not save. Please check the times.")}</span>}
      </div>
    </form>
  );
}
