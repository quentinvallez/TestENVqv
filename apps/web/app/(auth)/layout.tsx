import { LanguagePicker } from "@/components/language-picker";
import { UnbirdLogo } from "@/components/unbird-logo";
import { I18nProvider } from "@/lib/i18n/client";
import { getLang } from "@/lib/i18n/server";
import { unbirdViewport } from "@/lib/unbird-brand";

export const viewport = unbirdViewport;

export default async function AuthLayout({ children }: { children: React.ReactNode }) {
  const lang = await getLang();
  return (
    <I18nProvider lang={lang}>
    <div lang={lang} data-brand="unbird" className="flex min-h-dvh items-center justify-center px-4 py-12">
      <div className="w-full max-w-[360px]">
        <UnbirdLogo className="mb-8" />
        {children}
        <LanguagePicker className="mt-8 justify-center" />
      </div>
    </div>
    </I18nProvider>
  );
}
