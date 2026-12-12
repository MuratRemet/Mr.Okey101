import Link from "next/link";
import { Suspense } from "react";
import { notFound, redirect } from "next/navigation";
import { hasLocale } from "@/i18n/config";
import { getDictionary, type Dictionary } from "@/i18n/dictionaries";
import { PageShell } from "@/components/PageShell";
import { ItemButton } from "@/components/business/ActionForm";
import { getCurrentUser } from "@/server/auth/session";
import { getAdminOverview } from "@/server/admin/service";
import { businessStatusAction } from "./actions";
import { MailTest } from "@/components/admin/MailTest";
import { mailSettingsSummary } from "@/server/mail";

export default async function AdminPage({ params }: PageProps<"/[lang]/admin">) {
  const { lang } = await params;
  if (!hasLocale(lang)) notFound();
  const dict = await getDictionary(lang);
  return (
    <PageShell lang={lang} title={dict.admin.title} narrow={false}>
      <Suspense fallback={<p>{dict.auth.loading}</p>}>
        <Admin lang={lang} dict={dict} />
      </Suspense>
    </PageShell>
  );
}

const fmt = (iso: string, lang: string) => new Date(iso).toLocaleString(lang, { dateStyle: "short", timeStyle: "short", timeZone: "Europe/Amsterdam" });

async function Admin({ lang, dict }: { lang: string; dict: Dictionary }) {
  const user = await getCurrentUser();
  if (!user) redirect(`/${lang}/account/login`);
  if (!user.isPlatformAdmin) {
    if (user.adminNeeds2fa) redirect(`/${lang}/account/2fa?next=/${lang}/admin`);
    notFound();
  }
  const data = await getAdminOverview(user);
  const t = dict.admin;
  const card = "rounded-3xl bg-white p-5 ring-1 ring-black/5";
  return (
    <div className="space-y-6">
      <p className="text-muted">{t.lead}</p>
      <p className="rounded-2xl bg-orange/10 px-4 py-3 text-sm">{t.twofaNote}</p>

      <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        {(Object.keys(data.stats) as (keyof typeof data.stats)[]).map((k) => (
          <li key={k} className="rounded-3xl bg-navy p-4 text-white">
            <div className="text-xs font-semibold text-white/70">{t.stats[k]}</div>
            <div className="text-3xl font-extrabold tabular-nums">{data.stats[k]}</div>
          </li>
        ))}
      </ul>

      <Link href={`/${lang}/admin/vision`} className="flex min-h-14 items-center justify-between rounded-3xl bg-purple px-5 font-bold text-white">
        {t.vision.link} <span aria-hidden="true">→</span>
      </Link>

      <section className={card} aria-labelledby="mail-h">
        <h2 id="mail-h" className="text-xl font-extrabold">{t.mail.title}</h2>
        <p className="mb-3 text-sm text-muted">{t.mail.lead}</p>
        <MailTest t={t.mail} summary={mailSettingsSummary()} />
      </section>

      <section className={card} aria-labelledby="biz-h">
        <h2 id="biz-h" className="mb-3 text-xl font-extrabold">{t.businesses}</h2>
        {data.businesses.length === 0 ? (
          <p className="text-muted">{t.none}</p>
        ) : (
          <ul className="divide-y divide-black/5">
            {data.businesses.map((b) => (
              <li key={b.id} className="flex flex-wrap items-center justify-between gap-2 py-3">
                <div>
                  <p className="font-bold">
                    {b.name}{" "}
                    <span className={`ml-1 rounded-full px-2 py-0.5 text-xs font-bold ${b.status === "active" ? "bg-green-100 text-green-900" : "bg-red-100 text-red-900"}`}>
                      {b.status === "active" ? `✓ ${t.active}` : `⛔ ${t.suspended}`}
                    </span>
                  </p>
                  <p className="text-xs text-muted">
                    {b.country} · {b.tables} {t.tables} · {t.owner}: {b.owners.join(", ") || "–"} · {fmt(b.createdAt, lang)}
                  </p>
                </div>
                <ItemButton
                  action={businessStatusAction}
                  op={b.status === "active" ? "suspend" : "activate"}
                  id={b.id}
                  label={b.status === "active" ? t.suspend : t.activate}
                  tone={b.status === "active" ? "danger" : "neutral"}
                  confirmText={b.status === "active" ? t.suspendConfirm.replace("{name}", b.name) : undefined}
                  errors={dict.business.errors}
                />
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className={card} aria-labelledby="users-h">
        <h2 id="users-h" className="mb-3 text-xl font-extrabold">{t.users}</h2>
        <ul className="divide-y divide-black/5 text-sm">
          {data.users.map((u) => (
            <li key={u.id} className="flex flex-wrap justify-between gap-2 py-2">
              <span>
                <span className="font-semibold">{u.name}</span> · <span className="break-all">{u.email}</span>
              </span>
              <span className="text-muted">
                {u.verified ? `✓ ${t.verified}` : t.unverified} · {fmt(u.createdAt, lang)}
              </span>
            </li>
          ))}
        </ul>
      </section>

      <section className={card} aria-labelledby="log-h">
        <h2 id="log-h" className="mb-3 text-xl font-extrabold">{t.log}</h2>
        <ul className="divide-y divide-black/5 font-mono text-xs">
          {data.logs.map((l) => (
            <li key={l.id} className="py-1.5">
              {fmt(l.at, lang)} · <span className="font-bold">{l.action}</span>
              {l.business && ` · ${l.business}`}
              {l.actor && ` · ${l.actor}`}
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
