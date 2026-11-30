/**
 * Unbird's own look (fonts and tokens) for the back office and login pages.
 * Import this from a layout and put data-brand="unbird" on its outer element;
 * client-facing pages never import it, so they keep the agency's look.
 */
import type { Viewport } from "next";
import "@fontsource-variable/archivo/wdth.css";
import "@fontsource/poppins/400.css";
import "@fontsource/poppins/500.css";
import "@fontsource/poppins/600.css";
import "../app/unbird.css";

/** Browser bar colour on our own screens, the brand's page colour. */
export const unbirdViewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f5f2ed" },
    { media: "(prefers-color-scheme: dark)", color: "#0e0e0e" },
  ],
};
