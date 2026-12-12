import Link from "next/link";
import { Suspense } from "react";
import { notFound } from "next/navigation";
import { hasLocale } from "@/i18n/config";
import { getDictionary, type Dictionary } from "@/i18n/dictionaries";
import { PageShell } from "@/components/PageShell";
import { getCurrentUser } from "@/server/auth/session";
import { isDatabaseConfigured } from "@/server/db";
import { viewInvite } from "@/server/business/team";
import { acceptInviteAction } from "../../business/team-actions";
import { logoutAction } from "../../account/actions";

export default function InvitePage({ params, searchParams }: PageProps<"/[lang]/invite/[token]">) {
  return (
    <Suspense fallback={<p className="p-6 text-muted">…</p>}>
      <Page params={params} searchParams={searchParams} />
    </Suspense>
  );
}

const fill = (s: string, v: Record<string, string>) => s.replace(/\{(\w+)\}/g, (_, k: string) => v[k] ?? "");

async function Page({ params, searchParams }: { params: Promise<{ lang: string; token: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { lang } = await params;
  if (!hasLocale(lang)) notFound();
  const dict = await getDictionary(lang);
  return (
    <PageShell lang={lang} title={dict.invite.title}>
      <Invite params={params} searchParams={searchParams} dict={dict} />
    </PageShell>
  );
}

async function Invite({ params, searchParams, dict }: { params: Promise<{ lang: string; token: string }>; searchParams: Promise<Record<string, string | string[] | undefined>>; dict: Dictionary }) {
  const user = await getCurrentUser(); // eerst de cookie lezen: deze pagina is altijd persoonlijk
  const { lang, token } = await params;
  const sp = await searchParams;
  const t = dict.invite;
  const error = typeof sp.error === "string" ? sp.error : null;
  if (!isDatabaseConfigured()) return <p>{dict.business.errors.unavailable}</p>;
  const inv = await viewInvite(token);
  const box = "rounded-3xl bg-white p-5 ring-1 ring-black/5 space-y-4";
  const btn = "inline-flex min-h-14 items-center justify-center rounded-2xl px-6 text-lg font-bold";

  if (inv.status !== "open") {
    return (
      <div className={box}>
        <p role="alert" className="font-semibold">{inv.status === "invalid" ? t.invalid : fill(inv.status === "expired" ? t.expired : t.used, { business: inv.businessName })}</p>
        <Link href={`/${lang}`} className="font-bold text-purple underline">{t.home}</Link>
      </div>
    );
  }

  const here = `/${lang}/invite/${token}`;
  const role = dict.business.roles[inv.role];
  return (
    <div className={box}>
      <p className="text-lg">{fill(t.text, { business: inv.businessName, role })}</p>
      <p className="text-sm text-muted">{fill(t.forEmail, { email: inv.email })}</p>
      {error && <p role="alert" className="rounded-2xl bg-red-50 px-4 py-3 text-sm font-semibold text-red-800">{fill(t.errors[error as keyof typeof t.errors] ?? t.errors.unknown, { email: inv.email })}</p>}
      {!user ? (
        <>
          <p>{t.loginFirst}</p>
          <div className="flex flex-wrap gap-2">
            <Link href={`/${lang}/account/login?next=${encodeURIComponent(here)}`} className={`${btn} bg-orange text-navy`}>{dict.auth.login}</Link>
            <Link href={`/${lang}/account/register?next=${encodeURIComponent(here)}`} className={`${btn} bg-white text-ink ring-1 ring-black/10`}>{dict.auth.register}</Link>
          </div>
        </>
      ) : user.email.toLowerCase() !== inv.email ? (
        <>
          <p className="rounded-2xl bg-orange/10 px-4 py-3">{fill(t.otherEmail, { me: user.email, email: inv.email })}</p>
          <form action={logoutAction.bind(null, lang)}>
            <button className={`${btn} bg-white text-ink ring-1 ring-black/10`}>{dict.auth.logout}</button>
          </form>
        </>
      ) : (
        <form action={acceptInviteAction.bind(null, lang, token)}>
          <button className={`${btn} w-full bg-orange text-navy`}>{t.accept}</button>
        </form>
      )}
    </div>
  );
}
