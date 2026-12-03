"use client";

import { useRef, useState, useTransition } from "react";
import { Check, RotateCcw } from "lucide-react";
import { Button, Panel } from "@/components/ui";
import { cn } from "@/lib/cn";
import type { MessageTextState } from "../../actions";
import { useT } from "@/lib/i18n/client";
import { msg } from "@/lib/i18n";

type Lang = "nl" | "fr" | "en" | "de";
type Texts = Partial<Record<Lang, string>>;

const langs: { id: Lang; label: string; name: string }[] = [
  { id: "nl", label: "NL", name: msg("Dutch") },
  { id: "fr", label: "FR", name: msg("French") },
  { id: "en", label: "EN", name: msg("English") },
  { id: "de", label: "DE", name: msg("German") },
];

const words = [
  { token: "{name}", label: msg("Client's first name"), sample: "An" },
  { token: "{address}", label: msg("Address"), sample: "Kerkstraat 12, 9000 Gent" },
  { token: "{agent}", label: msg("Agent"), sample: "" },
] as const;

/** The same filling-in as the server's fillMessageText, for the preview. */
const fill = (text: string, agent: string) =>
  text.replace(/([ \t]*)\{(name|address|agent)\}/g, (_, space: string, key: string) => {
    const value = key === "agent" ? agent : words.find((w) => w.token === `{${key}}`)!.sample;
    return value ? space + value : "";
  });

/** One routine client message, worded per language; what is left as our text stays ours. */
export function MessageTextEditor({
  own,
  defaults,
  tails,
  agencyLang,
  agent,
  max,
  canEdit,
  save,
}: {
  own: Texts;
  defaults: Record<Lang, string>;
  /** What follows the text in each language: times or the visit, the link, the signature. */
  tails: Record<Lang, string>;
  agencyLang: Lang;
  /** The agent's name in the preview. */
  agent: string;
  max: number;
  canEdit: boolean;
  save: (texts: Texts | null) => Promise<MessageTextState>;
}) {
  const t = useT();
  const [texts, setTexts] = useState<Record<Lang, string>>(() => ({
    nl: own.nl ?? defaults.nl,
    fr: own.fr ?? defaults.fr,
    en: own.en ?? defaults.en,
    de: own.de ?? defaults.de,
  }));
  const [lang, setLang] = useState<Lang>(agencyLang);
  const [dirty, setDirty] = useState(false);
  const [state, setState] = useState<MessageTextState>();
  const [pending, startTransition] = useTransition();
  const area = useRef<HTMLTextAreaElement>(null);

  const isOwn = (l: Lang) => texts[l].trim() !== "" && texts[l].trim() !== defaults[l].trim();
  const langName = t(langs.find((l) => l.id === lang)!.name);
  const unknown = [...texts[lang].matchAll(/\{([^{}\s]*)\}/g)].map((m) => m[0]).find((p) => !words.some((w) => w.token === p));

  const change = (value: string) => {
    setTexts({ ...texts, [lang]: value });
    setDirty(true);
    setState(undefined);
  };
  const insert = (token: string) => {
    const el = area.current;
    const at = el?.selectionStart ?? texts[lang].length;
    const end = el?.selectionEnd ?? at;
    change(texts[lang].slice(0, at) + token + texts[lang].slice(end));
    requestAnimationFrame(() => {
      el?.focus();
      el?.setSelectionRange(at + token.length, at + token.length);
    });
  };
  const submit = (value: Texts | null) =>
    startTransition(async () => {
      const result = await save(value);
      setState(result);
      if (result?.savedAt) {
        setDirty(false);
        setTexts({ nl: result.own?.nl ?? defaults.nl, fr: result.own?.fr ?? defaults.fr, en: result.own?.en ?? defaults.en, de: result.own?.de ?? defaults.de });
      }
    });

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <span className="text-muted">{t("Text in")}</span>
        <div className="inline-flex rounded-md border border-line bg-panel p-0.5">
          {langs.map((l) => (
            <button
              key={l.id}
              type="button"
              onClick={() => setLang(l.id)}
              aria-pressed={l.id === lang}
              className={cn("relative rounded px-2.5 py-1 text-[12px] transition-colors", l.id === lang ? "bg-hover font-medium text-fg" : "text-muted hover:text-fg")}
            >
              {l.label}
              {isOwn(l.id) && <span className="absolute top-0.5 right-0.5 size-1.5 rounded-full bg-fg" aria-label={t("Your text")} />}
            </button>
          ))}
        </div>
        <span className="text-[12px] text-muted">
          {isOwn(lang) ? t("Clients who speak {language} get your text.", { language: langName }) : t("Clients who speak {language} get our text.", { language: langName })}
        </span>
      </div>

      <Panel className="p-3 sm:p-4">
        <textarea
          ref={area}
          value={texts[lang]}
          readOnly={!canEdit}
          maxLength={max}
          rows={7}
          onChange={(e) => change(e.target.value)}
          aria-label={`${t("Your text")} (${langName})`}
          className="w-full resize-y rounded-md border border-line bg-panel px-3 py-2 leading-relaxed outline-none focus:border-line-strong"
        />
        {canEdit && (
          <div className="mt-2 flex flex-wrap items-center gap-1.5">
            <span className="text-[12px] text-muted">{t("Fill in per client:")}</span>
            {words.map((w) => (
              <button
                key={w.token}
                type="button"
                onClick={() => insert(w.token)}
                className="inline-flex h-7 items-center gap-1 rounded-full border border-line px-2.5 text-[12px] text-muted transition-colors hover:border-line-strong hover:text-fg"
              >
                <code className="text-fg">{w.token}</code>
                <span>{t(w.label)}</span>
              </button>
            ))}
          </div>
        )}
        {unknown && <p className="mt-2 text-[12px] text-danger">{t("{placeholder} isn't a word we can fill in. Use {words}.", { placeholder: unknown, words: "{name}, {address}, {agent}" })}</p>}
      </Panel>

      <div>
        <div className="mb-1 text-[12px] font-medium text-muted">{t("What the client gets")}</div>
        <Panel className="whitespace-pre-wrap px-4 py-3 leading-relaxed">
          {fill(texts[lang].trim() || defaults[lang], agent)}
          {"\n\n"}
          <span className="text-muted">{tails[lang]}</span>
        </Panel>
        <p className="mt-1.5 text-[12px] text-muted">
          {t("The part in grey is added on its own: free times or the confirmed visit, the link and the agent's signature. A first WhatsApp message uses the fixed template approved by WhatsApp.")}
        </p>
      </div>

      {canEdit && (
        <div className="sticky bottom-0 -mx-1 mt-1 flex flex-wrap items-center gap-3 border-t border-line bg-panel px-1 py-3">
          <Button variant="primary" type="button" disabled={pending || !dirty || Boolean(unknown)} onClick={() => submit(texts)}>
            {pending ? t("Saving…") : t("Save text")}
          </Button>
          {isOwn(lang) && (
            <Button type="button" variant="ghost" disabled={pending} onClick={() => change(defaults[lang])}>
              <RotateCcw className="size-3.5" />
              {t("Use our text in {language}", { language: langName })}
            </Button>
          )}
          {state?.error && <span className="text-danger">{state.error}</span>}
          {state?.savedAt && !dirty && (
            <span className="inline-flex items-center gap-1 text-muted">
              <Check className="size-3.5 text-success" />
              {t("Saved. The next messages use this text.")}
            </span>
          )}
        </div>
      )}
    </div>
  );
}
