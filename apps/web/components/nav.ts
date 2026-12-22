import { Briefcase, Building2, CalendarDays, ClipboardList, HousePlus, LayoutGrid, Settings, UserRound, Users, type LucideIcon } from "lucide-react";
import { msg } from "@/lib/i18n";

/** `also`: other pages that belong to this entry (highlighted with it). */
export type NavItem = { href: string; label: string; icon: LucideIcon; also?: string[] };

/*
 * Leads board, Appointments and Widget previews have no menu entry: their pages
 * still work by address (/leads, /appointments, /previews; previews are for our
 * own sales use). Book a caller from Calendar → "Book" (/appointments/new).
 */
export const navSections: { title?: string; items: NavItem[] }[] = [
  {
    items: [
      { href: "/", label: msg("Dashboard"), icon: LayoutGrid },
      { href: "/requests", label: msg("Viewing requests"), icon: ClipboardList },
      { href: "/valuations", label: msg("Valuation requests"), icon: HousePlus },
      { href: "/calendar", label: msg("Calendar"), icon: CalendarDays, also: ["/appointments"] },
    ],
  },
  {
    title: msg("Records"),
    items: [
      { href: "/listings", label: msg("Listings"), icon: Building2 },
      { href: "/contacts", label: msg("Contacts"), icon: UserRound },
      { href: "/agents", label: msg("Agents"), icon: Users },
    ],
  },
  {
    items: [{ href: "/settings", label: msg("Settings"), icon: Settings, also: ["/widget"] }],
  },
];

/** Only for the Unbird team (admins of the platform agency): the client back office. Agencies never see it. */
export const platformNavItem: NavItem = { href: "/platform", label: msg("Clients"), icon: Briefcase, also: ["/signups"] };

/** The menu, with "Clients" at the end for the Unbird team. */
export function menuSections(platform: boolean) {
  return platform ? [...navSections, { title: msg("Unbird"), items: [platformNavItem] }] : navSections;
}

export function navItemActive(item: Pick<NavItem, "href" | "also">, pathname: string) {
  if (item.href === "/") return pathname === "/";
  return [item.href, ...(item.also ?? [])].some((href) => pathname === href || pathname.startsWith(`${href}/`));
}
