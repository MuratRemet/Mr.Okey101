import { Suspense } from "react";
import { notFound, redirect } from "next/navigation";
import { hasLocale } from "@/i18n/config";
import { getDictionary, type Dictionary } from "@/i18n/dictionaries";
import { PageShell } from "@/components/PageShell";
import { TwoFactor } from "@/components/auth/TwoFactor";
import { getSessionState } from "@/server/auth/session";
import { twofaAction } from "./actions";

export default async function TwofaPage({ params, searchParams }: PageProps<"/[lang]/account/2fa">) {
  const { lang } = await params;
  if (!hasLocale(lang)) notFound();
  const dict = await getDictionary(lang);
  return (
    <PageShell lang={lang} title={dict.twofa.title}>
      <Suspense fallback={<p>{dict.auth.loading}</p>}>
        <Panel lang={lang} t={dict.twofa} searchParams={searchParams} />
      </Suspense>
    </PageShell>
  );
}

async function Panel({ lang, t, searchParams }: { lang: string; t: Dictionary["twofa"]; searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const st = await getSessionState();
  if (!st) redirect(`/${lang}/account/login?next=/${lang}/account/2fa`);
  const sp = await searchParams;
  const next = typeof sp.next === "string" ? sp.next : "";
  const mode = st.twofaEnabled ? (st.mfaDone ? "manage" : "verify") : "setup";
  return (
    <TwoFactor
      t={t}
      mode={mode}
      next={next}
      adminNeeds2fa={st.user.adminNeeds2fa}
      emailVerified={st.user.emailVerified}
      recoveryLeft={st.recoveryLeft}
      action={twofaAction.bind(null, lang)}
    />
  );
}
