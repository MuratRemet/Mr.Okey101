import { Suspense } from "react";
import { notFound, redirect } from "next/navigation";
import { hasLocale } from "@/i18n/config";
import { getDictionary, type Dictionary } from "@/i18n/dictionaries";
import { PageShell } from "@/components/PageShell";
import { QueryNotice } from "@/components/auth/QueryNotice";
import { ResendVerification } from "@/components/auth/ResendVerification";
import { getCurrentUser } from "@/server/auth/session";
import { logoutAction, resendVerificationAction } from "./actions";

export default async function AccountPage({ params }: PageProps<"/[lang]/account">) {
  const { lang } = await params;
  if (!hasLocale(lang)) notFound();
  const t = (await getDictionary(lang)).auth;
  return (
    <PageShell lang={lang} title={t.account}>
      <Suspense fallback={<p>{t.loading}</p>}>
        <AccountPanel lang={lang} t={t} />
      </Suspense>
    </PageShell>
  );
}

async function AccountPanel({ lang, t }: { lang: string; t: Dictionary["auth"] }) {
  const user = await getCurrentUser();
  if (!user) redirect(`/${lang}/account/login`);
  return (
    <div className="space-y-4">
      <QueryNotice param="verified" message={t.verified} />
      <h2 className="text-2xl font-extrabold">{t.welcome.replace("{name}", user.displayName)}</h2>
      <div className="rounded-3xl bg-white p-5 ring-1 ring-black/5">
        <p className="text-sm text-muted">{t.signedInAs}</p>
        <p className="font-bold break-all">{user.email}</p>
        {user.emailVerified ? (
          <p className="mt-3 text-sm font-semibold text-green-800">✓ {t.verified}</p>
        ) : (
          <div className="mt-3 space-y-2">
            <p className="rounded-2xl bg-orange/10 px-4 py-3 text-sm">{t.notVerified}</p>
            <ResendVerification action={resendVerificationAction.bind(null, lang)} label={t.resend} done={t.resent} busy={t.busy} errors={t.errors} />
          </div>
        )}
      </div>
      <a href={`/${lang}/account/games`} className="flex min-h-14 items-center justify-between rounded-3xl bg-white px-5 font-bold text-ink ring-1 ring-black/10">
        🎲 {t.myGamesLink} <span aria-hidden="true">→</span>
      </a>
      <a href={`/${lang}/rules`} className="flex min-h-14 items-center justify-between rounded-3xl bg-white px-5 font-bold text-ink ring-1 ring-black/10">
        📖 {t.rulesLink} <span aria-hidden="true">→</span>
      </a>
      <a href={`/${lang}/business`} className="flex min-h-14 items-center justify-between rounded-3xl bg-navy px-5 font-bold text-white">
        {t.myBusinesses} <span aria-hidden="true">→</span>
      </a>
      {user.isPlatformAdmin && (
        <a href={`/${lang}/admin`} className="flex min-h-14 items-center justify-between rounded-3xl bg-purple px-5 font-bold text-white">
          ⚙ {t.adminLink} <span aria-hidden="true">→</span>
        </a>
      )}
      <form action={logoutAction.bind(null, lang)}>
        <button type="submit" className="min-h-12 rounded-2xl px-6 font-semibold ring-1 ring-black/10">
          {t.logout}
        </button>
      </form>
    </div>
  );
}
