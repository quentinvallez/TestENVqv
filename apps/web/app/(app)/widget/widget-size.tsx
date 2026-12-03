"use client";

import { useState, useTransition } from "react";
import { Check } from "lucide-react";
import { textOn } from "@viewing/core/colour";
import { msg } from "@/lib/i18n";
import { useT } from "@/lib/i18n/client";
import { type WidgetSize, widgetSizes } from "@/lib/widget-size";

const FALLBACK = "#111111";
const labels: Record<WidgetSize, string> = { small: msg("Small"), medium: msg("Medium"), large: msg("Large") };

/**
 * How big the widget shows on the agency's website: the floating button (which pulses in
 * the agency's colour), its panel and the widget in the page. Saved on click, with a preview
 * of the button at its real size.
 */
export function WidgetSizePicker({
  current,
  colour,
  canEdit,
  save,
}: {
  current: WidgetSize;
  colour: string | null;
  canEdit: boolean;
  save: (size: WidgetSize) => Promise<void>;
}) {
  const t = useT();
  const [size, setSize] = useState<WidgetSize>(current);
  const [saved, setSaved] = useState(false);
  const [pending, start] = useTransition();
  const brand = colour ?? FALLBACK;
  const s = widgetSizes[size];

  const pick = (next: WidgetSize) => {
    setSize(next);
    setSaved(false);
    start(async () => {
      await save(next);
      setSaved(true);
    });
  };

  return (
    <div className="grid gap-4 md:grid-cols-[minmax(0,1fr)_minmax(0,300px)]">
      <div className="flex min-w-0 flex-col gap-3">
        <div role="radiogroup" aria-label={t("Widget size")} className="inline-flex w-fit rounded-full border border-line bg-panel p-0.5">
          {(Object.keys(widgetSizes) as WidgetSize[]).map((key) => (
            <button
              key={key}
              type="button"
              role="radio"
              aria-checked={size === key}
              disabled={!canEdit || pending}
              onClick={() => size !== key && pick(key)}
              className={`h-8 rounded-full px-4 text-[13px] transition-colors ${size === key ? "bg-primary text-primary-fg" : "text-muted hover:text-fg"} disabled:cursor-default`}
            >
              {t(labels[key])}
            </button>
          ))}
        </div>
        <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-[12px]">
          <dt className="text-muted">{t("Floating button")}</dt>
          <dd className="tabular-nums">{t("{n} px high", { n: String(s.button) })}</dd>
          <dt className="text-muted">{t("Panel on a computer")}</dt>
          <dd className="tabular-nums">{t("{n} px wide", { n: String(s.panel) })}</dd>
          <dt className="text-muted">{t("Widget in the page")}</dt>
          <dd className="tabular-nums">{Math.round(s.zoom * 100)}%</dd>
        </dl>
        <p className="text-[12px] text-faint">{t("On phones the panel always fills the screen. The button pulses gently in your colour, except for visitors who turned off animations.")}</p>
        {!canEdit && <p className="text-[12px] text-muted">{t("Only the agency's admins can change it.")}</p>}
        {saved && !pending && (
          <span className="inline-flex items-center gap-1 text-[12px] text-muted" role="status">
            <Check className="size-3.5 text-success" />
            {t("Saved. Your website shows it on the next page view.")}
          </span>
        )}
      </div>
      <div aria-label={t("Preview")} className="relative h-[180px] overflow-hidden rounded-md border border-line bg-[#ffffff] text-[#1a1a1a] [color-scheme:light]">
        <div className="flex h-6 items-center gap-1 border-b border-[#e8e8e8] px-2">
          {[0, 1, 2].map((i) => (
            <span key={i} className="size-1.5 rounded-full bg-[#d4d4d4]" />
          ))}
        </div>
        <div className="p-3">
          <div className="h-2 w-28 rounded-full bg-[#e5e5e5]" />
          <div className="mt-1.5 h-2 w-20 rounded-full bg-[#efefef]" />
          <div className="mt-1.5 h-2 w-24 rounded-full bg-[#efefef]" />
        </div>
        <div
          className="widget-pulse absolute right-4 bottom-4 flex items-center rounded-full font-semibold"
          style={
            {
              "--pulse": brand,
              background: brand,
              color: textOn(brand),
              height: s.button,
              fontSize: s.font,
              gap: 10,
              paddingLeft: Math.round(s.button / 3),
              paddingRight: Math.round(s.button * 0.4),
            } as React.CSSProperties
          }
        >
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" style={{ width: s.icon, height: s.icon }} aria-hidden>
            <rect x="3" y="5" width="18" height="16" rx="2" />
            <path d="M16 3v4M8 3v4M3 10h18" />
          </svg>
          {t("Plan een bezoek")}
        </div>
      </div>
    </div>
  );
}
