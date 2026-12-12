import Link from "next/link";
import { Suspense } from "react";
import { notFound, redirect } from "next/navigation";
import { hasLocale } from "@/i18n/config";
import { getDictionary, type Dictionary } from "@/i18n/dictionaries";
import { PageShell } from "@/components/PageShell";
import { ActionForm } from "@/components/business/ActionForm";
import { getCurrentUser } from "@/server/auth/session";
import { listMyBusinesses } from "@/server/business/service";
import { createBusinessAction } from "./actions";

export default async function BusinessesPage({ params }: PageProps<"/[lang]/business">) {
  const { lang } = await params;
  if (!hasLocale(lang)) notFound();
  const dict = await getDictionary(lang);
  return (
    <PageShell lang={lang} title={dict.business.title} narrow={false}>
      <Suspense fallback={<p>{dict.auth.loading}</p>}>
        <Businesses lang={lang} dict={dict} />
      </Suspense>
    </PageShell>
  );
}

const input = "mt-1 block min-h-12 w-full rounded-xl border border-black/15 bg-white px-3 text-base font-normal";

async function Businesses({ lang, dict }: { lang: string; dict: Dictionary }) {
  const user = await getCurrentUser();
  if (!user) redirect(`/${lang}/account/login`);
  const t = dict.business;
  const list = await listMyBusinesses(user.id);
  return (
    <div className="space-y-6">
      <p className="text-muted">{t.lead}</p>
      {list.length === 0 ? (
        <p className="rounded-2xl bg-white p-5 ring-1 ring-black/5">{t.none}</p>
      ) : (
        <ul className="grid gap-3 sm:grid-cols-2">
          {list.map((b) => (
            <li key={b.id}>
              <Link href={`/${lang}/business/${b.id}`} className="block rounded-3xl bg-white p-5 ring-1 ring-black/5 hover:ring-purple">
                <span className="block text-lg font-extrabold">{b.name}</span>
                <span className="text-sm text-muted">
                  {t.yourRole}: {t.roles[b.role]}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}

      <section className="rounded-3xl bg-white p-5 ring-1 ring-black/5" aria-labelledby="new-h">
        <h2 id="new-h" className="mb-3 text-xl font-extrabold">{t.newBusiness}</h2>
        {!user.emailVerified ? (
          <p className="rounded-2xl bg-orange/10 px-4 py-3 text-sm">
            {t.verifyFirst}{" "}
            <Link href={`/${lang}/account`} className="font-bold text-purple underline">{dict.auth.account}</Link>
          </p>
        ) : (
          <ActionForm action={createBusinessAction.bind(null, lang)} submitLabel={t.create} busyLabel={dict.auth.busy} messages={{ created: t.created, skipped: t.skipped, saved: t.saved }} errors={t.errors}>
            <label className="block text-sm font-bold">
              {t.name}
              <input name="name" required minLength={2} maxLength={120} className={input} />
            </label>
            <div className="grid gap-3 sm:grid-cols-3">
              <label className="block text-sm font-bold">
                {t.locationName}
                <input name="locationName" maxLength={120} className={input} />
              </label>
              <label className="block text-sm font-bold">
                {t.city}
                <input name="city" maxLength={80} className={input} />
              </label>
              <label className="block text-sm font-bold">
                {t.country}
                <select name="country" defaultValue={lang === "tr" ? "TR" : "NL"} className={input}>
                  <option value="NL">Nederland</option>
                  <option value="BE">België / Belgique</option>
                  <option value="DE">Deutschland</option>
                  <option value="TR">Türkiye</option>
                </select>
              </label>
            </div>
          </ActionForm>
        )}
      </section>
    </div>
  );
}
