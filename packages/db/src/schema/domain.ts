import {
  boolean,
  index,
  integer,
  jsonb,
  pgTable,
  smallint,
  text,
  timestamp,
  uniqueIndex,
} from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";
import { organization, user } from "./auth";
import { id, timestamps } from "./columns";

// An agency is a Better Auth organization. Every domain row carries agencyId so
// tenant isolation is a single, uniform filter.
const agencyId = () =>
  text()
    .notNull()
    .references(() => organization.id, { onDelete: "cascade" });

export type Language = "nl" | "fr" | "en" | "de";

export type Branding = {
  logoUrl?: string;
  primaryColor?: string;
  accentColor?: string;
  fontFamily?: string;
  /** Set while primaryColor is the colour read from this website; unset once the agency picks its own. */
  detectedFrom?: string;
  /** The colour last read from the agency's website, kept for "reset to my website's colour". */
  detectedColor?: string;
};

/** Text in the client languages; a missing language falls back to the agency's own, then any other. */
export type Localized = Partial<Record<Language, string>>;

/**
 * A question asked in the booking widget before the client leaves their
 * details: pick one option ("choice") or a short free answer ("text").
 * Option and question ids stay stable when the text is edited.
 */
export type BookingQuestion = {
  id: string;
  kind: "choice" | "text";
  question: Localized;
  options?: { id: string; label: Localized }[];
};

export type WidgetSize = "small" | "medium" | "large";

/** What widget.js shows on the agency's website besides the placeholders it fills. */
export type WidgetSettings = {
  /** The agency's own booking questions per kind of listing. Unset = our default questions. */
  questions?: { sale?: BookingQuestion[]; rent?: BookingQuestion[] };
  /** Floating "free valuation" button at the bottom right of every page. On unless turned off. */
  valuationLauncher?: boolean;
  /** Floating "book a viewing" button on listing pages found on the website, when the page has no placeholder. On unless turned off. */
  bookingLauncher?: boolean;
  /** How big the widget shows on the agency's website: the floating button, its panel and the widget in the page. Unset = "medium". */
  size?: WidgetSize;
  /** Where widget.js was last seen running: the install check at setup. */
  seen?: { firstAt: string; lastAt: string; url: string };
  /** The system the agency's site is built with, read from its home page at setup, for the install guide. */
  siteBuilder?: string;
};

/**
 * The agency's own messaging channels. Tokens are encrypted by the integration
 * layer before they are stored here.
 */
export type ChannelSettings = {
  whatsapp?: { phoneNumberId: string; displayNumber: string; accessToken: string };
  /** The last Gmail forwarding confirmation that reached the inbox address, so the agency can confirm forwarding without reading our mail. */
  gmailForwarding?: { code: string; link: string | null; account: string | null; receivedAt: string };
  /** Where the copy of a portal lead goes when the listing's agent has no email (or no listing was matched), e.g. info@agency.be. */
  leadCopyAddress?: string;
  /** Who gets an email about each new valuation request (Settings → Valuation requests); empty: the agent of that area. */
  valuationAlertAddresses?: string[];
};

/** Outcome of the last import of listings from the agency's website. */
export type WebsiteSync = {
  lastRunAt?: string;
  /** When we last searched the sitemaps and overview pages for listing pages. */
  discoveredAt?: string;
  /** Listings read from the site so far. */
  found?: number;
  /** Listing pages found on the site, read or still to read. */
  pages?: number;
  created?: number;
  updated?: number;
  /** Listings whose page disappeared, now archived. */
  removed?: number;
  failed?: number;
  /** Listing pages the site's robots.txt doesn't let us read. */
  blocked?: number;
  /** Seconds the site's robots.txt asks between requests. */
  crawlDelay?: number;
  /** Pages still to read; the next run continues with them. */
  remaining?: number;
  error?: string;
  /** The overview pages (for sale, for rent, new builds): what each says it has and what we found on it. */
  overviews?: WebsiteOverview[];
  /** A search of the site for listing pages, spread over several runs until done. */
  discovery?: WebsiteDiscovery;
  /** Pictures laid over listing cards' photos (a "VENDU!" sticker), keyed by address, with the status Claude read in them ("none": no status). */
  badgeImages?: Record<string, "under_offer" | "sold" | "rented" | "none">;
};

export type WebsiteOverview = {
  url: string;
  /** The number of listings the page says it has ("265 resultaten"), sold and under option included. */
  stated: number | null;
  /** Distinct listing pages found on it, over all its pages. */
  found: number;
  /** Pages of the overview we went through. */
  pages: number;
  /** How we got past page 1: page links, the site's own search form, a guessed page address, a browser, or its listings from the sitemap. */
  via: "single" | "links" | "form" | "guess" | "browser" | "sitemap";
  /** Every page of it was read; false while a search is still going. */
  complete: boolean;
  /** It says it has more pages than we could open ("load more" lists): it doesn't hold every listing on offer. */
  more?: boolean;
};

export type WebsiteDiscovery = {
  startedAt: string;
  doneAt?: string;
  /** Pages still to read, each with the overview it belongs to (null: the home page, a sitemap). */
  queue: { url: string; root: string | null; guess?: boolean; sitemap?: boolean; project?: boolean }[];
  visited: string[];
  sitemapsQueued?: boolean;
  sitemapsRead?: number;
  /** New-build project pages queued so far. */
  projects?: number;
  /** Overviews read again with a browser. */
  rendered?: string[];
  /** The site's language we read ("nl" for "/nl/…"; null: the one without a language in its addresses). Others are skipped. */
  language?: string | null;
  /** How this site numbers its pages, once a tried page address worked ("page", "start", "path"). */
  pagingKey?: string;
  /** The first address seen for each listing, when a site gives one listing several ("?id=1462" on two pages). */
  keys?: Record<string, string>;
  /** Address templates of the listing cards on the overviews (cards at "/nl/te-koop/ronse/huis/woning/793" give one): a link of one of them is a listing, not an overview. */
  listingShapes?: string[];
  /** Folders whose pages are the cards of the overviews, for sites whose listing addresses carry no number ("/pand/villa-in-het-groen"). */
  listingFolders?: string[];
  /** Pictures seen on one listing card so far, with that card and its overview: on a second card, one may be a status sticker. */
  singleImages?: Record<string, [string, string | null]>;
};

/** Which automatic jobs run for the agency. Every job is on unless turned off. */
export type AutomationSettings = {
  /** Reminder the day before a viewing or valuation visit. Sent on its own unless autonomy.reminders is "suggest". */
  reminders?: boolean;
  /** After a viewing that ended, mark it completed and draft a follow-up the next day. */
  followUps?: boolean;
  /** Draft a message with new times when an agent marks a client as a no-show. */
  noShows?: boolean;
  /** Draft a nudge when a lead has not answered our last message. */
  nudges?: boolean;
  /** Days without an answer before a nudge. */
  nudgeAfterDays?: number;
  /** Email the agent when a client books, moves or cancels a viewing or valuation visit. */
  agentAlerts?: boolean;
  /** Forward each portal email that the portals sent straight to the inbox address to the listing's agent (or channels.leadCopyAddress). On unless turned off. */
  portalLeadCopies?: boolean;
  /** End client emails with a link to continue on WhatsApp (the client writes first), while they aren't on WhatsApp with us. */
  whatsappInvite?: boolean;
  /** Client email replies go to the agent's own mailbox; the inbox address only gets a silent copy (no draft), so check-ins stop. On unless turned off. */
  repliesToAgent?: boolean;
  /** GDPR: erase clients nobody has been in touch with for this many months (0 = never). Owners/tenants and clients in a deal are kept. */
  retentionMonths?: number;
};

/**
 * How much an AI agent may do on its own, per capability. Keys in use:
 * reminders, follow_ups, no_shows, nudges, booking_confirmations,
 * occupant_alerts, portal_replies (answer a portal lead that asks to visit with
 * free times and the listing's booking link). Client messages are sent on their
 * own (fixed text) unless the key is "suggest".
 */
export type Autonomy = Record<string, "suggest" | "act_and_notify" | "act">;

/**
 * The agency's own wording of routine client messages (Settings → Client
 * messages), per message kind and language, with {name}, {address} and {agent}
 * filled in for each client. A kind or language left out uses our text.
 */
export type MessageTexts = Partial<Record<string, Partial<Record<Language, string>>>>;

export const agencySettings = pgTable("agency_settings", {
  agencyId: text()
    .primaryKey()
    .references(() => organization.id, { onDelete: "cascade" }),
  websiteUrl: text(),
  inboundEmailAlias: text().unique(),
  defaultLanguage: text().$type<Language>().notNull().default("nl"),
  timezone: text().notNull().default("Europe/Brussels"),
  branding: jsonb().$type<Branding>().notNull().default({}),
  autonomy: jsonb().$type<Autonomy>().notNull().default({}),
  widget: jsonb().$type<WidgetSettings>().notNull().default({}),
  channels: jsonb().$type<ChannelSettings>().notNull().default({}),
  automations: jsonb().$type<AutomationSettings>().notNull().default({}),
  websiteSync: jsonb().$type<WebsiteSync>().notNull().default({}),
  messageTexts: jsonb().$type<MessageTexts>().notNull().default({}),
  /** Our own fixes for reading this agency's website, set by the Unbird team (not shown to the agency). */
  importProfile: jsonb().$type<ImportProfile>().notNull().default({}),
  ...timestamps,
});

/**
 * Unbird's own record of a client agency, kept by the platform team in the
 * client back office (/platform): never shown to the agency itself.
 */
export const agencyAccounts = pgTable("agency_accounts", {
  agencyId: text()
    .primaryKey()
    .references(() => organization.id, { onDelete: "cascade" }),
  status: text().$type<AccountStatus>().notNull().default("trial"),
  /** Internal notes by the Unbird team. */
  notes: text(),
  /** "early" gets new features before the other offices. */
  releaseGroup: text().$type<ReleaseGroup>().notNull().default("standard"),
  /** A feature turned on or off for this office only, overriding its release group. */
  features: jsonb().$type<Record<string, boolean>>().notNull().default({}),
  ...timestamps,
});

export const offices = pgTable(
  "offices",
  {
    id: id("ofc"),
    agencyId: agencyId(),
    name: text().notNull(),
    street: text(),
    postcode: text(),
    city: text(),
    phone: text(),
    email: text(),
    ...timestamps,
  },
  (t) => [index().on(t.agencyId)],
);

export type AccountStatus = "trial" | "pilot" | "paying" | "paused" | "stopped";
export type ReleaseGroup = "early" | "standard";

/**
 * How we read one agency's website, on top of the general rules: extra
 * overview pages to start from, addresses to leave out, and always reading the
 * overviews with a browser. Set by the Unbird team, so a site is fixed
 * without a release.
 */
export type ImportProfile = {
  /** Overview pages (for sale, for rent…) to search besides the ones linked from the home page. */
  overviews?: string[];
  /** Pages whose address contains one of these texts are never taken as listings ("/verkocht", "?archive"). */
  skip?: string[];
  /** Read every overview with a browser too, not only the ones that fall short. */
  browser?: boolean;
};

/** A real estate agent. May exist before they have a login (userId null). */
export const agents = pgTable(
  "agents",
  {
    id: id("agt"),
    agencyId: agencyId(),
    officeId: text().references(() => offices.id, { onDelete: "set null" }),
    userId: text().references(() => user.id, { onDelete: "set null" }),
    name: text().notNull(),
    // Agents read from the agency's website often have only a phone number.
    email: text(),
    phone: text(),
    avatarUrl: text(),
    source: text().$type<"website">(), // set when the agent was added from the agency's website
    color: text(),
    languages: jsonb().$type<Language[]>().notNull().default(["nl"]),
    slotMinutes: smallint().notNull().default(30),
    bufferMinutes: smallint().notNull().default(15),
    active: boolean().notNull().default(true),
    ...timestamps,
  },
  (t) => [index().on(t.agencyId), uniqueIndex().on(t.agencyId, t.email)],
);

/** Weekly working hours used to compute bookable slots. */
export const availabilityRules = pgTable(
  "availability_rules",
  {
    id: id("avl"),
    agencyId: agencyId(),
    agentId: text()
      .notNull()
      .references(() => agents.id, { onDelete: "cascade" }),
    weekday: smallint().notNull(), // 0 = Sunday
    startMinute: smallint().notNull(), // minutes after midnight, local time
    endMinute: smallint().notNull(),
  },
  (t) => [index().on(t.agentId)],
);

export const calendarConnections = pgTable(
  "calendar_connections",
  {
    id: id("cal"),
    agencyId: agencyId(),
    // Null for an office mailbox (info@, contact@, …; several allowed): read for leads, and replies go from it when the listing's agent has none.
    agentId: text().references(() => agents.id, { onDelete: "cascade" }),
    provider: text().$type<"google" | "microsoft">().notNull(),
    accountEmail: text().notNull(),
    // Encrypted at rest by the integration layer, never stored in plain text.
    credentials: text().notNull(),
    // What the agent allowed: "calendar" (busy times, viewings in their agenda), "mail" (send from their mailbox)
    // "rules" (Outlook only: create the mail rule that forwards portal leads; no access to their mail)
    // and "leads" (Outlook only: read lead emails from the portals and the agency's website as they arrive).
    scopes: jsonb().$type<("calendar" | "mail" | "rules" | "leads")[]>().notNull().default(["calendar"]),
    syncState: jsonb().$type<Record<string, unknown>>().notNull().default({}),
    status: text().$type<"active" | "expired" | "revoked">().notNull().default("active"),
    ...timestamps,
  },
  (t) => [
    index().on(t.agentId),
    uniqueIndex().on(t.agentId, t.provider),
    // An office mailbox (agentId null) is one per address.
    uniqueIndex("calendar_connections_office_idx").on(t.agencyId, t.accountEmail).where(sql`${t.agentId} is null`),
  ],
);

export type ListingStatus = "draft" | "active" | "under_offer" | "sold" | "rented" | "archived";
/**
 * Who opens the door for viewings. "agent": the agency has the key, so only the
 * agent's agenda counts. "owner" / "tenant": someone lives there and gives the
 * times the home can be visited through their own link.
 */
export type ListingAccess = "agent" | "owner" | "tenant";

export const listings = pgTable(
  "listings",
  {
    id: id("lst"),
    agencyId: agencyId(),
    officeId: text().references(() => offices.id, { onDelete: "set null" }),
    agentId: text().references(() => agents.id, { onDelete: "set null" }),
    reference: text().notNull(),
    status: text().$type<ListingStatus>().notNull().default("draft"),
    transaction: text().$type<"sale" | "rent">().notNull(),
    propertyType: text().notNull(), // house, apartment, villa, land, commercial...
    title: text(),
    description: text(),
    street: text(),
    houseNumber: text(),
    postcode: text(),
    city: text(),
    price: integer(), // euros (monthly rent for rentals)
    bedrooms: smallint(),
    bathrooms: smallint(),
    livingArea: integer(), // m²
    plotArea: integer(), // m²
    epcScore: integer(), // kWh/m²/year
    epcLabel: text(),
    features: jsonb().$type<Record<string, unknown>>().notNull().default({}),
    photos: jsonb().$type<{ url: string; caption?: string }[]>().notNull().default([]),
    websiteUrl: text(),
    // External references such as { immoweb: "11223344" }, used to match portal leads.
    portalRefs: jsonb().$type<Record<string, string>>().notNull().default({}),
    // For sold or rented listings: when, and the final price, used as comparables in valuations.
    soldAt: timestamp({ withTimezone: true }),
    soldPrice: integer(),
    access: text().$type<ListingAccess>().notNull().default("agent"),
    // Hours of notice the occupants need before a viewing; null = the usual minimum.
    viewingNoticeHours: smallint(),
    ...timestamps,
  },
  (t) => [index().on(t.agencyId, t.status), uniqueIndex().on(t.agencyId, t.reference)],
);

/**
 * The owner or tenant of a listing. Their private link (`token`, no account)
 * lets them give the times the home can be visited, see upcoming viewings and
 * report a problem; they get an alert for each booked, moved or cancelled viewing.
 */
export const listingOccupants = pgTable(
  "listing_occupants",
  {
    id: id("occ"),
    agencyId: agencyId(),
    listingId: text()
      .notNull()
      .references(() => listings.id, { onDelete: "cascade" }),
    contactId: text()
      .notNull()
      .references(() => contacts.id, { onDelete: "cascade" }),
    role: text().$type<"owner" | "tenant">().notNull(),
    token: text()
      .notNull()
      .unique()
      .$defaultFn(() => crypto.randomUUID()),
    alerts: boolean().notNull().default(true),
    lastSeenAt: timestamp({ withTimezone: true }),
    ...timestamps,
  },
  (t) => [index().on(t.agencyId, t.listingId), uniqueIndex().on(t.listingId, t.contactId)],
);

/** Weekly times a listing can be visited, as its occupants gave them; local time like availability_rules. */
export const listingWindows = pgTable(
  "listing_windows",
  {
    id: id("lsw"),
    agencyId: agencyId(),
    listingId: text()
      .notNull()
      .references(() => listings.id, { onDelete: "cascade" }),
    weekday: smallint().notNull(), // 0 = Sunday
    startMinute: smallint().notNull(),
    endMinute: smallint().notNull(),
  },
  (t) => [index().on(t.listingId)],
);

/** Periods the occupants can't receive visitors, e.g. a holiday. */
export const listingBlocks = pgTable(
  "listing_blocks",
  {
    id: id("lsb"),
    agencyId: agencyId(),
    listingId: text()
      .notNull()
      .references(() => listings.id, { onDelete: "cascade" }),
    startsAt: timestamp({ withTimezone: true }).notNull(),
    endsAt: timestamp({ withTimezone: true }).notNull(),
    note: text(),
  },
  (t) => [index().on(t.listingId, t.startsAt)],
);

/**
 * Pages of the agency's own website that the importer has read: listing pages
 * (linked to the listing they filled), and other pages so they aren't read again.
 */
export const websitePages = pgTable(
  "website_pages",
  {
    id: id("wpg"),
    agencyId: agencyId(),
    url: text().notNull(),
    kind: text().$type<"pending" | "listing" | "other" | "gone" | "error">().notNull().default("pending"),
    listingId: text().references(() => listings.id, { onDelete: "set null" }),
    /** Hash of the page text, so unchanged pages aren't read again by the AI. */
    contentHash: text(),
    /** What read the listing facts: structured data in the page, our rules, or Claude. */
    extractedBy: text().$type<"structured" | "rules" | "ai">(),
    /** The contact person named on the page, also when they aren't one of the agency's agents yet. */
    agentName: text(),
    /** The overview pages that show this page as a listing card, from the latest search of the site. */
    foundOn: text().array().notNull().default(sql`'{}'::text[]`),
    /** The status the listing's card shows on an overview ("Optie", "Verkocht"), which some sites show only there. */
    cardStatus: text().$type<"under_offer" | "sold" | "rented">(),
    lastError: text(),
    lastCheckedAt: timestamp({ withTimezone: true }),
    ...timestamps,
  },
  (t) => [uniqueIndex().on(t.agencyId, t.url), index().on(t.listingId), index().on(t.agencyId, t.kind)],
);

/**
 * The booking widget shown on a prospect agency's own listings, as a page of ours (never on their site): what we read
 * from their site, and pictures of it when it can't be shown in a frame. Belongs to the agency that made it (ours,
 * for sales); opened by anyone with its link until it expires.
 */
export const widgetPreviews = pgTable(
  "widget_previews",
  {
    id: id("wpv"),
    agencyId: agencyId(),
    /** The secret part of the preview's link. */
    token: text().notNull().unique(),
    site: text().notNull(),
    name: text(),
    brandColor: text(),
    language: text().$type<"nl" | "fr" | "en" | "de">().notNull().default("nl"),
    homeFramable: boolean().notNull().default(false),
    listingFramable: boolean().notNull().default(false),
    listings: jsonb().$type<WidgetPreviewListing[]>().notNull().default([]),
    /** JPEG pictures (base64) of the home page and the first listing, on a computer and a phone, when the site can't be framed. */
    homeShot: text(),
    listingShot: text(),
    homeShotPhone: text(),
    listingShotPhone: text(),
    /**
     * The HTML of the pages we read (home, and each listing in the order of `listings`), shown back with their own
     * styles and images when the site keeps itself out of frames. Never loaded with the preview itself.
     */
    pages: jsonb().$type<{ home: string | null; listings: (string | null)[] }>(),
    /** "back_office": made by the agency; "public": asked for on the preview form, with the prospect's email. */
    source: text().$type<"back_office" | "public">().notNull().default("back_office"),
    email: text(),
    views: integer().notNull().default(0),
    demoBookings: integer().notNull().default(0),
    lastViewedAt: timestamp({ withTimezone: true }),
    expiresAt: timestamp({ withTimezone: true }).notNull(),
    ...timestamps,
  },
  (t) => [index().on(t.agencyId, t.createdAt)],
);

/**
 * An agency asking for an Unbird workspace. Requests belong to the platform's own agency
 * (PLATFORM_AGENCY_ID): its admins approve or decline them. Approval emails a link that is
 * valid 7 days; the workspace is created when the requester opens it and sets a password.
 */
export const signupRequests = pgTable(
  "signup_requests",
  {
    id: id("sgn"),
    agencyId: agencyId(),
    agencyName: text().notNull(),
    website: text(),
    name: text().notNull(),
    email: text().notNull(),
    phone: text(),
    note: text(),
    language: text().$type<Language>().notNull().default("en"),
    status: text().$type<"pending" | "approved" | "declined" | "completed">().notNull().default("pending"),
    /** sha256 of the secret in the approval link; the link itself is never stored. */
    tokenHash: text().unique(),
    tokenExpiresAt: timestamp({ withTimezone: true }),
    decidedAt: timestamp({ withTimezone: true }),
    decidedBy: text(),
    /** The workspace made from this request. */
    createdAgencyId: text().references(() => organization.id, { onDelete: "set null" }),
    completedAt: timestamp({ withTimezone: true }),
    /** Which data processing agreement the requester accepted when creating the workspace, and when. */
    dpaVersion: text(),
    dpaAcceptedAt: timestamp({ withTimezone: true }),
    ...timestamps,
  },
  (t) => [index().on(t.agencyId, t.status, t.createdAt), index("signup_requests_email_idx").on(sql`lower(${t.email})`)],
);

export type WidgetPreviewListing = {
  url: string;
  title: string | null;
  street: string | null;
  houseNumber: string | null;
  postcode: string | null;
  city: string | null;
  price: number | null;
  transaction: "sale" | "rent" | null;
  propertyType: string | null;
  bedrooms: number | null;
  livingArea: number | null;
  photo: string | null;
  agentName: string | null;
  status: "active" | "under_offer";
};

export const contacts = pgTable(
  "contacts",
  {
    id: id("con"),
    agencyId: agencyId(),
    firstName: text(),
    lastName: text(),
    email: text(),
    phone: text(),
    language: text().$type<Language>(),
    whatsappOptIn: boolean().notNull().default(false),
    notes: text(),
    ...timestamps,
  },
  (t) => [index().on(t.agencyId, t.email), index().on(t.agencyId, t.phone)],
);

/** Answers a client gave to the widget's qualifying questions. */
export type Qualification = {
  answers: { id: string; question: string; answer: string }[];
  /** Rule-based: hot = ready to act soon, warm = interested, cold = early or unlikely. */
  temperature?: "hot" | "warm" | "cold";
};

export type LeadSource = "immoweb" | "zimmo" | "immovlan" | "immoscoop" | "website" | "whatsapp" | "phone" | "manual" | "valuation";
/** What the client wants from the agency: buy or rent a listing, or sell their own property. */
export type LeadIntent = "buy" | "rent" | "sell";
export type LeadStage = "new" | "invited" | "booked" | "visited" | "follow_up" | "offer" | "won" | "lost";

export const leads = pgTable(
  "leads",
  {
    id: id("led"),
    agencyId: agencyId(),
    contactId: text()
      .notNull()
      .references(() => contacts.id, { onDelete: "cascade" }),
    listingId: text().references(() => listings.id, { onDelete: "set null" }),
    agentId: text().references(() => agents.id, { onDelete: "set null" }),
    source: text().$type<LeadSource>().notNull(),
    intent: text().$type<LeadIntent>().notNull().default("buy"),
    stage: text().$type<LeadStage>().notNull().default("new"),
    message: text(),
    qualification: jsonb().$type<Qualification>(),
    ...timestamps,
  },
  (t) => [index().on(t.agencyId, t.stage), index().on(t.listingId)],
);

export type AppointmentStatus = "scheduled" | "confirmed" | "cancelled" | "completed" | "no_show";

/**
 * An open house (kijkdag): the agent is at a listing for a block of time and
 * many visitors come, booked in short time slots with room for several each.
 */
export const openHouses = pgTable(
  "open_houses",
  {
    id: id("ohs"),
    agencyId: agencyId(),
    listingId: text()
      .notNull()
      .references(() => listings.id, { onDelete: "cascade" }),
    agentId: text()
      .notNull()
      .references(() => agents.id, { onDelete: "restrict" }),
    startsAt: timestamp({ withTimezone: true }).notNull(),
    endsAt: timestamp({ withTimezone: true }).notNull(),
    /** Length of each time slot; 0 = no time slots, visitors pick the whole block (walk-in). */
    slotMinutes: smallint().notNull().default(15),
    /** Visitors per time slot (or in all, without time slots). */
    perSlot: smallint().notNull().default(4),
    /** Until it is over, visitors can only book the open house, not other times for this listing. */
    exclusive: boolean().notNull().default(true),
    status: text().$type<"planned" | "cancelled">().notNull().default("planned"),
    note: text(),
    externalEventId: text(), // one event in the agent's calendar for the whole block
    ...timestamps,
  },
  (t) => [index().on(t.listingId, t.startsAt), index().on(t.agentId, t.startsAt)],
);

export const appointments = pgTable(
  "appointments",
  {
    id: id("apt"),
    agencyId: agencyId(),
    agentId: text()
      .notNull()
      .references(() => agents.id, { onDelete: "restrict" }),
    listingId: text().references(() => listings.id, { onDelete: "set null" }),
    contactId: text().references(() => contacts.id, { onDelete: "set null" }),
    leadId: text().references(() => leads.id, { onDelete: "set null" }),
    /** Set when the viewing is a visitor's place at an open house. */
    openHouseId: text().references(() => openHouses.id, { onDelete: "set null" }),
    type: text().$type<"viewing" | "valuation" | "call" | "other">().notNull().default("viewing"),
    status: text().$type<AppointmentStatus>().notNull().default("scheduled"),
    startsAt: timestamp({ withTimezone: true }).notNull(),
    endsAt: timestamp({ withTimezone: true }).notNull(),
    location: text(),
    notes: text(),
    externalEventId: text(), // event id in the agent's Google/Outlook calendar
    manageToken: text()
      .notNull()
      .$defaultFn(() => crypto.randomUUID()), // for cancel/reschedule links
    ...timestamps,
  },
  (t) => [index().on(t.agencyId, t.startsAt), index().on(t.agentId, t.startsAt)],
);

export type Channel = "email" | "whatsapp" | "sms";
/** Where a conversation lives: the agent's mailbox, the agency's own address, or the business WhatsApp number. */
export type ChannelProvider = "outlook" | "gmail" | "email" | "whatsapp_business" | "sms";
export type ConversationCategory =
  | "valuation"
  | "booking"
  | "viewing_request"
  | "reschedule"
  | "cancellation"
  | "question"
  | "offer"
  | "feedback"
  | "confirmation"
  | "other";
export type Priority = "high" | "normal" | "low";

export type ValuationAnswers = {
  propertyType: "house" | "apartment" | "villa";
  livingArea: number;
  plotArea?: number;
  bedrooms: number;
  bathrooms: number;
  yearBuilt?: number;
  condition: "to_renovate" | "good" | "renovated" | "new";
  epcLabel?: "A+" | "A" | "B" | "C" | "D" | "E" | "F";
  kitchen?: "basic" | "standard" | "high_end";
  extras: ("garage" | "garden" | "terrace" | "pool" | "solar")[];
  plans?: "sell_soon" | "sell_later" | "curious";
};

export type ValuationResult = {
  low: number;
  high: number;
  point: number;
  confidence: "high" | "medium" | "low";
  method: "market_and_comparables" | "market" | "comparables";
  /** Statbel figures used; `period` like "Q3 2025 – Q2 2026" for the last four quarters. */
  marketMedian?: { municipality: string; propertyType: string; year: number; period?: string; median: number; transactions: number };
  adjustments: { key: string; factor: number }[];
  comparables: { street: string; city: string; propertyType: string; livingArea: number | null; price: number; soldAt: string }[];
};

/** A home valuation requested through the website widget; becomes a seller lead once the phone is verified. */
export const valuations = pgTable(
  "valuations",
  {
    id: id("val"),
    agencyId: agencyId(),
    contactId: text().references(() => contacts.id, { onDelete: "set null" }),
    leadId: text().references(() => leads.id, { onDelete: "set null" }),
    agentId: text().references(() => agents.id, { onDelete: "set null" }),
    token: text()
      .notNull()
      .unique()
      .$defaultFn(() => crypto.randomUUID()),
    street: text().notNull(),
    houseNumber: text(),
    postcode: text().notNull(),
    city: text().notNull(),
    answers: jsonb().$type<ValuationAnswers>().notNull(),
    firstName: text(),
    email: text(),
    phone: text().notNull(),
    language: text().$type<Language>().notNull().default("nl"),
    verificationCode: text().notNull(),
    verificationMethod: text().$type<"whatsapp" | "sms" | "demo">(),
    verifiedAt: timestamp({ withTimezone: true }),
    result: jsonb().$type<ValuationResult>(),
    ...timestamps,
  },
  (t) => [index().on(t.agencyId, t.createdAt)],
);

export const conversations = pgTable(
  "conversations",
  {
    id: id("cnv"),
    agencyId: agencyId(),
    contactId: text().references(() => contacts.id, { onDelete: "set null" }),
    leadId: text().references(() => leads.id, { onDelete: "set null" }),
    agentId: text().references(() => agents.id, { onDelete: "set null" }),
    listingId: text().references(() => listings.id, { onDelete: "set null" }),
    channel: text().$type<Channel>().notNull(),
    provider: text().$type<ChannelProvider>(),
    subject: text(),
    // Filled by the planner agent when a message comes in.
    category: text().$type<ConversationCategory>(),
    priority: text().$type<Priority>().notNull().default("normal"),
    summary: text(),
    status: text().$type<"open" | "waiting" | "done">().notNull().default("open"),
    unread: boolean().notNull().default(true),
    externalThreadId: text(),
    lastMessageAt: timestamp({ withTimezone: true }),
    ...timestamps,
  },
  (t) => [index().on(t.agencyId, t.lastMessageAt)],
);

export const messages = pgTable(
  "messages",
  {
    id: id("msg"),
    agencyId: agencyId(),
    conversationId: text()
      .notNull()
      .references(() => conversations.id, { onDelete: "cascade" }),
    direction: text().$type<"inbound" | "outbound">().notNull(),
    // Outbound only: "simulated" until the channel is connected, then "sent" or "failed".
    delivery: text().$type<"simulated" | "sent" | "failed">(),
    authorType: text().$type<ActorType>(),
    subject: text(),
    body: text().notNull(),
    // Filled by the AI: e.g. "cancel", "reschedule", "question", "confirm".
    intent: text(),
    metadata: jsonb().$type<Record<string, unknown>>().notNull().default({}),
    // Id at the provider (email Message-ID, WhatsApp message id), for threading, status updates and deduplication.
    externalId: text(),
    sentAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index().on(t.conversationId, t.sentAt), index().on(t.agencyId, t.externalId)],
);

/**
 * Short links in messages we send (`<SHORT_LINK_URL>/l/<code>` redirects to `target`). One per
 * client and address, so they go with the client when their data is erased (cascade); links in
 * internal emails to agents have no contact. The code is random and long enough not to be guessed,
 * since some targets (a manage link) act as a key.
 */
export const shortLinks = pgTable(
  "short_links",
  {
    code: text().primaryKey(),
    agencyId: agencyId(),
    contactId: text().references(() => contacts.id, { onDelete: "cascade" }),
    target: text().notNull(),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index().on(t.agencyId, t.contactId)],
);

export type ActorType = "user" | "agent" | "contact" | "system";

/**
 * Append-only log of everything that happens. AI agents subscribe to these
 * events, and the log doubles as their memory and as the activity feed.
 */
export const events = pgTable(
  "events",
  {
    id: id("evt"),
    agencyId: agencyId(),
    type: text().notNull(), // e.g. "lead.created", "appointment.booked"
    subjectType: text().notNull(),
    subjectId: text().notNull(),
    actorType: text().$type<ActorType>().notNull(),
    actorId: text(),
    data: jsonb().$type<Record<string, unknown>>().notNull().default({}),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index().on(t.agencyId, t.createdAt), index().on(t.subjectType, t.subjectId)],
);

export type AutomationRule = "reminder" | "follow_up" | "no_show" | "nudge" | "occupant_digest" | "occupant_nudge";

/**
 * One row per thing an automatic job did, so each reminder, follow-up or nudge
 * happens once however often the jobs run. `dueKey` tells repeats apart, e.g.
 * the start time a reminder was for, so a moved viewing gets a new reminder.
 */
export const automationRuns = pgTable(
  "automation_runs",
  {
    id: id("aut"),
    agencyId: agencyId(),
    rule: text().$type<AutomationRule>().notNull(),
    subjectType: text().notNull(),
    subjectId: text().notNull(),
    dueKey: text().notNull(),
    outcome: text().$type<"pending" | "sent" | "drafted" | "skipped" | "failed">().notNull().default("pending"),
    proposalId: text(),
    messageId: text(),
    detail: jsonb().$type<Record<string, unknown>>().notNull().default({}),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex().on(t.agencyId, t.rule, t.subjectId, t.dueKey), index().on(t.agencyId, t.createdAt)],
);

export type ProposalStatus = "pending" | "approved" | "rejected" | "executed" | "failed";

/**
 * An action an AI agent wants to take but needs a human to approve, depending on
 * the agency's autonomy settings. Approving runs the named tool with the input.
 */
export const proposals = pgTable(
  "proposals",
  {
    id: id("prp"),
    agencyId: agencyId(),
    agentName: text().notNull(), // which AI agent, e.g. "planner"
    conversationId: text().references(() => conversations.id, { onDelete: "cascade" }),
    kind: text(), // e.g. "reply", "follow_up"
    generatedBy: text().$type<"ai" | "template">(),
    toolName: text().notNull(),
    input: jsonb().$type<Record<string, unknown>>().notNull(),
    summary: text().notNull(), // one line for the inbox
    reasoning: text(),
    subjectType: text(),
    subjectId: text(),
    status: text().$type<ProposalStatus>().notNull().default("pending"),
    decidedBy: text().references(() => user.id, { onDelete: "set null" }),
    decidedAt: timestamp({ withTimezone: true }),
    result: jsonb().$type<Record<string, unknown>>(),
    ...timestamps,
  },
  (t) => [index().on(t.agencyId, t.status)],
);
