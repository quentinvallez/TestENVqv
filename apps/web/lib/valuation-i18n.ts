import type { WidgetLang } from "./widget-i18n";

type Options = Record<string, string>;
type Text = {
  /** The floating button widget.js shows on every page of the agency's site. */
  launcher: string;
  close: string;
  title: string;
  intro: string;
  steps: [string, string, string, string];
  street: string;
  number: string;
  postcode: string;
  city: string;
  type: string;
  types: Options;
  livingArea: string;
  plotArea: string;
  bedrooms: string;
  bathrooms: string;
  yearBuilt: string;
  condition: string;
  conditions: Options;
  epc: string;
  epcUnknown: string;
  kitchen: string;
  kitchens: Options;
  extras: string;
  extraOptions: Options;
  plans: string;
  planOptions: Options;
  firstName: string;
  phone: string;
  email: string;
  consent: (agency: string) => string;
  privacyLink: string;
  next: string;
  back: string;
  submit: string;
  verifyTitle: string;
  verifyWhatsApp: string;
  verifyHint: string;
  demoCode: (code: string) => string;
  code: string;
  verify: string;
  wrongCode: string;
  doneTitle: string;
  doneText: (agency: string) => string;
  pickTime: string;
  error: string;
  report: {
    title: string;
    visitTitle: string;
    visitText: (agent: string) => string;
    book: string;
    booked: (when: string) => string;
  };
};

export const valuationText: Record<WidgetLang, Text> = {
  nl: {
    launcher: "Gratis schatting",
    close: "Sluiten",
    title: "Gratis schatting van uw woning",
    intro: "Een makelaar van ons kantoor schat uw woning gratis en vrijblijvend ter plaatse. Vertel ons eerst kort iets over uw woning.",
    steps: ["Adres", "Woning", "Staat", "Uw gegevens"],
    street: "Straat",
    number: "Nr.",
    postcode: "Postcode",
    city: "Gemeente",
    type: "Type woning",
    types: { house: "Huis", apartment: "Appartement", villa: "Villa / open bebouwing" },
    livingArea: "Bewoonbare oppervlakte (m²)",
    plotArea: "Perceel (m²)",
    bedrooms: "Slaapkamers",
    bathrooms: "Badkamers",
    yearBuilt: "Bouwjaar (optioneel)",
    condition: "Staat van de woning",
    conditions: { to_renovate: "Te renoveren", good: "Goed", renovated: "Gerenoveerd", new: "Nieuwbouw" },
    epc: "EPC-label",
    epcUnknown: "Weet ik niet",
    kitchen: "Keuken",
    kitchens: { basic: "Eenvoudig", standard: "Standaard", high_end: "Luxe" },
    extras: "Extra's",
    extraOptions: { garage: "Garage", garden: "Tuin", terrace: "Terras", pool: "Zwembad", solar: "Zonnepanelen" },
    plans: "Wat zijn uw plannen?",
    planOptions: { sell_soon: "Verkopen binnen 6 maanden", sell_later: "Later verkopen", curious: "Gewoon benieuwd" },
    firstName: "Voornaam",
    phone: "GSM-nummer",
    email: "E-mail (optioneel)",
    consent: (agency) => `Ik ga akkoord dat ${agency} mij contacteert over deze schatting.`,
    privacyLink: "Privacyverklaring",
    next: "Volgende",
    back: "Terug",
    submit: "Vraag mijn gratis schatting aan",
    verifyTitle: "Bevestig uw nummer",
    verifyWhatsApp: "Bevestig via WhatsApp",
    verifyHint: "Stuur het vooraf ingevulde bericht en vul daarna de code in, of wacht even tot we ze ontvangen.",
    demoCode: (code) => `Demo: WhatsApp is nog niet gekoppeld. Uw code is ${code}.`,
    code: "Code",
    verify: "Bevestigen",
    wrongCode: "Deze code klopt niet.",
    doneTitle: "Bedankt, uw aanvraag is binnen",
    doneText: (agency) => `${agency} neemt contact met u op voor een gratis schatting ter plaatse. U kunt ook meteen zelf een moment kiezen.`,
    pickTime: "Kies een moment",
    error: "Er ging iets mis. Controleer uw gegevens.",
    report: {
      title: "Uw gratis schatting",
      visitTitle: "Gratis waardebepaling ter plaatse",
      visitText: (agent) => `${agent} komt vrijblijvend langs voor een nauwkeurige waardebepaling. Kies een moment:`,
      book: "Afspraak bevestigen",
      booked: (when) => `Uw afspraak is bevestigd: ${when}.`,
    },
  },
  fr: {
    launcher: "Estimation gratuite",
    close: "Fermer",
    title: "Estimation gratuite de votre bien",
    intro: "Un agent de notre agence estime votre bien gratuitement et sans engagement, sur place. Parlez-nous d'abord brièvement de votre bien.",
    steps: ["Adresse", "Bien", "État", "Vos coordonnées"],
    street: "Rue",
    number: "N°",
    postcode: "Code postal",
    city: "Commune",
    type: "Type de bien",
    types: { house: "Maison", apartment: "Appartement", villa: "Villa / 4 façades" },
    livingArea: "Surface habitable (m²)",
    plotArea: "Terrain (m²)",
    bedrooms: "Chambres",
    bathrooms: "Salles de bain",
    yearBuilt: "Année de construction (facultatif)",
    condition: "État du bien",
    conditions: { to_renovate: "À rénover", good: "Bon", renovated: "Rénové", new: "Neuf" },
    epc: "Label PEB",
    epcUnknown: "Je ne sais pas",
    kitchen: "Cuisine",
    kitchens: { basic: "Simple", standard: "Standard", high_end: "Haut de gamme" },
    extras: "Extras",
    extraOptions: { garage: "Garage", garden: "Jardin", terrace: "Terrasse", pool: "Piscine", solar: "Panneaux solaires" },
    plans: "Quels sont vos projets ?",
    planOptions: { sell_soon: "Vendre dans les 6 mois", sell_later: "Vendre plus tard", curious: "Simple curiosité" },
    firstName: "Prénom",
    phone: "GSM",
    email: "E-mail (facultatif)",
    consent: (agency) => `J'accepte que ${agency} me contacte au sujet de cette estimation.`,
    privacyLink: "Déclaration de confidentialité",
    next: "Suivant",
    back: "Retour",
    submit: "Demander mon estimation gratuite",
    verifyTitle: "Confirmez votre numéro",
    verifyWhatsApp: "Confirmer via WhatsApp",
    verifyHint: "Envoyez le message prérempli, puis saisissez le code, ou attendez que nous le recevions.",
    demoCode: (code) => `Démo : WhatsApp n'est pas encore connecté. Votre code est ${code}.`,
    code: "Code",
    verify: "Confirmer",
    wrongCode: "Ce code n'est pas correct.",
    doneTitle: "Merci, votre demande est bien reçue",
    doneText: (agency) => `${agency} vous contactera pour une estimation gratuite sur place. Vous pouvez aussi choisir tout de suite un moment.`,
    pickTime: "Choisir un moment",
    error: "Une erreur s'est produite. Vérifiez vos données.",
    report: {
      title: "Votre estimation gratuite",
      visitTitle: "Estimation gratuite sur place",
      visitText: (agent) => `${agent} passe sans engagement pour une estimation précise. Choisissez un moment :`,
      book: "Confirmer le rendez-vous",
      booked: (when) => `Votre rendez-vous est confirmé : ${when}.`,
    },
  },
  en: {
    launcher: "Free valuation",
    close: "Close",
    title: "Free valuation of your home",
    intro: "An agent from our office values your home for free and without obligation, on site. First tell us a little about your home.",
    steps: ["Address", "Home", "Condition", "Your details"],
    street: "Street",
    number: "No.",
    postcode: "Postcode",
    city: "Municipality",
    type: "Type of home",
    types: { house: "House", apartment: "Apartment", villa: "Villa / detached" },
    livingArea: "Living area (m²)",
    plotArea: "Plot (m²)",
    bedrooms: "Bedrooms",
    bathrooms: "Bathrooms",
    yearBuilt: "Year built (optional)",
    condition: "Condition",
    conditions: { to_renovate: "To renovate", good: "Good", renovated: "Renovated", new: "New build" },
    epc: "EPC label",
    epcUnknown: "Don't know",
    kitchen: "Kitchen",
    kitchens: { basic: "Basic", standard: "Standard", high_end: "High-end" },
    extras: "Extras",
    extraOptions: { garage: "Garage", garden: "Garden", terrace: "Terrace", pool: "Pool", solar: "Solar panels" },
    plans: "What are your plans?",
    planOptions: { sell_soon: "Sell within 6 months", sell_later: "Sell later", curious: "Just curious" },
    firstName: "First name",
    phone: "Mobile number",
    email: "Email (optional)",
    consent: (agency) => `I agree that ${agency} may contact me about this estimate.`,
    privacyLink: "Privacy notice",
    next: "Next",
    back: "Back",
    submit: "Request my free valuation",
    verifyTitle: "Confirm your number",
    verifyWhatsApp: "Confirm via WhatsApp",
    verifyHint: "Send the prefilled message, then enter the code, or wait until we receive it.",
    demoCode: (code) => `Demo: WhatsApp isn't connected yet. Your code is ${code}.`,
    code: "Code",
    verify: "Confirm",
    wrongCode: "That code isn't right.",
    doneTitle: "Thank you, we have your request",
    doneText: (agency) => `${agency} will contact you for a free valuation on site. You can also pick a time yourself right away.`,
    pickTime: "Pick a time",
    error: "Something went wrong. Please check your details.",
    report: {
      title: "Your free valuation",
      visitTitle: "Free valuation visit",
      visitText: (agent) => `${agent} will come by, without obligation, for an accurate valuation. Pick a time:`,
      book: "Confirm appointment",
      booked: (when) => `Your appointment is confirmed: ${when}.`,
    },
  },
  de: {
    launcher: "Kostenlose Bewertung",
    close: "Schließen",
    title: "Kostenlose Bewertung Ihrer Immobilie",
    intro: "Ein Makler unseres Büros bewertet Ihre Immobilie kostenlos und unverbindlich vor Ort. Erzählen Sie uns zuerst kurz etwas über Ihre Immobilie.",
    steps: ["Adresse", "Immobilie", "Zustand", "Ihre Angaben"],
    street: "Straße",
    number: "Nr.",
    postcode: "Postleitzahl",
    city: "Gemeinde",
    type: "Art der Immobilie",
    types: { house: "Haus", apartment: "Wohnung", villa: "Villa / freistehend" },
    livingArea: "Wohnfläche (m²)",
    plotArea: "Grundstück (m²)",
    bedrooms: "Schlafzimmer",
    bathrooms: "Badezimmer",
    yearBuilt: "Baujahr (optional)",
    condition: "Zustand",
    conditions: { to_renovate: "Renovierungsbedürftig", good: "Gut", renovated: "Renoviert", new: "Neubau" },
    epc: "Energieausweis (EPC)",
    epcUnknown: "Weiß ich nicht",
    kitchen: "Küche",
    kitchens: { basic: "Einfach", standard: "Standard", high_end: "Hochwertig" },
    extras: "Extras",
    extraOptions: { garage: "Garage", garden: "Garten", terrace: "Terrasse", pool: "Pool", solar: "Solaranlage" },
    plans: "Was haben Sie vor?",
    planOptions: { sell_soon: "Innerhalb von 6 Monaten verkaufen", sell_later: "Später verkaufen", curious: "Nur neugierig" },
    firstName: "Vorname",
    phone: "Handynummer",
    email: "E-Mail (optional)",
    consent: (agency) => `Ich bin einverstanden, dass ${agency} mich zu dieser Schätzung kontaktiert.`,
    privacyLink: "Datenschutzhinweis",
    next: "Weiter",
    back: "Zurück",
    submit: "Kostenlose Bewertung anfragen",
    verifyTitle: "Bestätigen Sie Ihre Nummer",
    verifyWhatsApp: "Über WhatsApp bestätigen",
    verifyHint: "Senden Sie die vorbereitete Nachricht und geben Sie dann den Code ein, oder warten Sie, bis wir sie erhalten.",
    demoCode: (code) => `Demo: WhatsApp ist noch nicht verbunden. Ihr Code lautet ${code}.`,
    code: "Code",
    verify: "Bestätigen",
    wrongCode: "Dieser Code ist nicht richtig.",
    doneTitle: "Danke, Ihre Anfrage ist eingegangen",
    doneText: (agency) => `${agency} meldet sich bei Ihnen für eine kostenlose Bewertung vor Ort. Sie können auch gleich selbst einen Termin wählen.`,
    pickTime: "Termin wählen",
    error: "Etwas ist schiefgelaufen. Bitte prüfen Sie Ihre Angaben.",
    report: {
      title: "Ihre kostenlose Bewertung",
      visitTitle: "Kostenloser Bewertungsbesuch",
      visitText: (agent) => `${agent} kommt unverbindlich vorbei, um Ihre Immobilie genau zu bewerten. Wählen Sie einen Termin:`,
      book: "Termin bestätigen",
      booked: (when) => `Ihr Termin ist bestätigt: ${when}.`,
    },
  },
};
