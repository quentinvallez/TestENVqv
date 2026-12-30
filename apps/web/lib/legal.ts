/**
 * Our company, as it appears in the data processing agreement agencies accept when they create
 * their workspace. While the name, address or courts are empty the DPA page shows a blank and the
 * join page asks for no acceptance (an agreement with blanks can't be accepted).
 */
export const provider = {
  name: "Unbird nv in oprichting",
  address: "Henri Joseph Reystraat 11, 9050 Gent",
  companyNumber: "",
  /** The city whose courts have jurisdiction (DPA clause 12). */
  courts: "Gent",
};

/** Change the version whenever the DPA text changes: acceptances are stored with it. */
export const DPA_VERSION = "2026-12-30";
export const DPA_PATH = "/legal/dpa";

/** The company number may stay empty until the company is registered: the DPA then says "not yet assigned". */
export const providerComplete = () => Boolean(provider.name && provider.address && provider.courts);

/** The DPA to accept at /join: an outside DPA_URL if set, else our own page once our details are filled in. */
export function dpaTerms(): { url: string; version: string } | null {
  if (process.env.DPA_URL) return { url: process.env.DPA_URL, version: process.env.DPA_VERSION || DPA_VERSION };
  return providerComplete() ? { url: DPA_PATH, version: DPA_VERSION } : null;
}
