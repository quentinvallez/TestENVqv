import { describe, expect, it } from "vitest";
import { describeHome, valuationAlertText } from "./valuation-alerts";

const answers = { propertyType: "house", livingArea: 160, plotArea: 450, bedrooms: 3, bathrooms: 1, condition: "good", epcLabel: "C", extras: ["garden"], plans: "sell_soon" } as const;

describe("valuation alert", () => {
  it("describes the home in the agency's language", () => {
    expect(describeHome({ ...answers, extras: [...answers.extras] }, "nl")).toBe("Huis · 160 m² · grond 450 m² · 3 slaapkamers · 1 badkamers · goede staat · EPC C · tuin");
  });

  it("names the owner, the address, the estimate and the link", () => {
    const { subject, text } = valuationAlertText({
      lang: "nl",
      owner: { name: "Anna", email: "anna@example.be", phone: "+32470123456" },
      place: "Kerkstraat 12, 9000 Gent",
      answers: { ...answers, extras: [...answers.extras] },
      result: { low: 380000, high: 420000 },
      agentName: "Sofie",
      link: "https://app.example/valuations/val_1",
    });
    expect(subject).toBe("Nieuwe schattingsaanvraag: Kerkstraat 12, 9000 Gent");
    expect(text).toContain("Eigenaar: Anna · +32470123456 · anna@example.be");
    expect(text).toContain("Verkoopplannen: binnen 6 maanden verkopen");
    expect(text.replace(/\s/g, " ")).toMatch(/Online schatting: € 380\.000 – € 420\.000/);
    expect(text).toContain("https://app.example/valuations/val_1");
  });

  it("says so when there is no online estimate", () => {
    const { text } = valuationAlertText({
      lang: "fr",
      owner: { name: null, email: null, phone: "+32470123456" },
      place: "Rue Haute 1, 1000 Bruxelles",
      answers: { ...answers, extras: [], plans: undefined },
      result: null,
      agentName: null,
      link: "https://app.example/valuations/val_2",
    });
    expect(text).toContain("Un propriétaire a demandé");
    expect(text).toContain("pas d'estimation en ligne");
    expect(text).not.toContain("Projet de vente");
  });
});
