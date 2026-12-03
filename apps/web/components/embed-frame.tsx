import { embedFontFaces, embedLook, embedRootCss } from "@/lib/embed-look";
import { toWidgetSize, widgetSizes } from "@/lib/widget-size";

/**
 * Wraps a widget shown inside an agency's website: their colours and font
 * (read from their page by widget.js), the size the agency chose, and a transparent page so
 * the site's own background shows through.
 */
export function EmbedFrame({
  query,
  savedBrand,
  size,
  children,
}: {
  query: Record<string, string | undefined>;
  savedBrand?: string | null;
  size?: string | null;
  children: React.ReactNode;
}) {
  const style = { ...embedLook(query, savedBrand), zoom: widgetSizes[toWidgetSize(size)].zoom };
  return (
    <>
      {/* The iframe is transparent only when its page is, and its color-scheme matches the site's. */}
      <style>{`html,body{background:transparent!important}${embedRootCss(query)}${embedFontFaces(query)}`}</style>
      <div data-embed-look className="embed-large p-4 text-fg sm:p-5" style={style}>
        {children}
      </div>
    </>
  );
}
