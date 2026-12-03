/**
 * The widget's size on an agency's website (Settings → Your widget): the
 * floating button, its panel, and how much the widget inside is enlarged.
 * Pure, used by widget.js, the embedded pages and the settings preview.
 */
export type WidgetSize = "small" | "medium" | "large";

export const widgetSizes: Record<WidgetSize, { zoom: number; button: number; font: number; icon: number; panel: number; panelHeight: number }> = {
  small: { zoom: 1, button: 46, font: 15, icon: 18, panel: 440, panelHeight: 760 },
  medium: { zoom: 1.12, button: 54, font: 16, icon: 20, panel: 540, panelHeight: 880 },
  large: { zoom: 1.25, button: 62, font: 18, icon: 22, panel: 640, panelHeight: 960 },
};

export function toWidgetSize(value: string | null | undefined): WidgetSize {
  return value === "small" || value === "large" ? value : "medium";
}
