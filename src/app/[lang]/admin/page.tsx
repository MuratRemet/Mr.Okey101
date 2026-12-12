import Link from "next/link";
import { Suspense } from "react";
import { notFound, redirect } from "next/navigation";
import { hasLocale } from "@/i18n/config";
import { getDictionary, type Dictionary } from "@/i18n/dictionaries";
import { PageShell } from "@/components/PageShell";
import { ItemButton } from "@/components/business/ActionForm";
import { getCurrentUser } from "@/server/auth/session";
import { getAdminOverview, searchUsers } from "@/server/admin/service";
import { businessStatusAction, userBlockAction } from "./actions";
import { BlockUser } from "@/components/admin/BlockUser";
import { MailTest } from "@/components/admin/MailTest";
import { mailSettingsSummary } from "@/server/mail";

export default async function AdminPage({ params, searchParams }: PageProps<"/[lang]/admin">) {
  const { lang } = await params;
  if (!hasLocale(lang)) notFound();
  const dict = await getDictionary(lang);
  return (
    <PageShell lang={lang} title={dict.admin.title} narrow={false}>
      <Suspense fallback={<p>{dict.auth.loading}</p>}>
        <Admin lang={lang} dict={dict} searchParams={searchParams} />
      </Suspense>
    </PageShell>
  );
}

const fmt = (iso: string, lang: string) => new Date(iso).toLocaleString(lang, { dateStyle: "short", timeStyle: "short", timeZone: "Europe/Amsterdam" });

async function Admin({ lang, dict, searchParams }: { lang: string; dict: Dictionary; searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const user = await getCurrentUser();
  if (!user) redirect(`/${lang}/account/login`);
  if (!user.isPlatformAdmin) {
    if (user.adminNeeds2fa) redirect(`/${lang}/account/2fa?next=/${lang}/admin`);
    notFound();
  }
  const sp = await searchParams;
  const q = typeof sp.q === "string" ? sp.q : "";
  const [data, people] = await Promise.all([getAdminOverview(user), searchUsers(user, q)]);
  const t = dict.admin;
  const u = t.userAdmin;
  const errs = { ...dict.business.errors, ...u.errors };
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
        <h2 id="users-h" className="mb-3 text-xl font-extrabold">{u.title}</h2>
        <form method="get" className="mb-3 flex gap-2" role="search">
          <input name="q" defaultValue={q} maxLength={100} placeholder={u.searchPlaceholder} aria-label={u.search} className="min-h-12 min-w-0 flex-1 rounded-2xl border border-black/15 px-4" />
          <button className="min-h-12 shrink-0 rounded-2xl bg-navy px-4 font-bold text-white">{u.search}</button>
        </form>
        <p className="mb-2 text-xs text-muted">{q ? u.results.replace("{n}", String(people.length)).replace("{q}", q) : u.newest}</p>
        <ul className="divide-y divide-black/5 text-sm">
          {people.map((p) => (
            <li key={p.id} className="space-y-1 py-3">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <span>
                  <span className="font-bold">{p.name}</span> · <span className="break-all">{p.email}</span>
                </span>
                <span className="flex flex-wrap gap-1 text-xs font-bold">
                  {p.blocked && <span className="rounded-full bg-red-100 px-2 py-0.5 text-red-900">⛔ {u.blocked}</span>}
                  {p.admin && <span className="rounded-full bg-purple/15 px-2 py-0.5 text-purple">⚙ {u.admin}</span>}
                  {p.twofa && <span className="rounded-full bg-green-100 px-2 py-0.5 text-green-900">🔐 2FA</span>}
                  <span className={`rounded-full px-2 py-0.5 ${p.verified ? "bg-black/5" : "bg-orange/15"}`}>{p.verified ? `✓ ${t.verified}` : t.unverified}</span>
                </span>
              </div>
              <p className="text-xs text-muted">
                {u.joined} {fmt(p.createdAt, lang)} · {u.lastLogin} {p.lastLogin ? fmt(p.lastLogin, lang) : "–"} · {u.businesses}: {p.businesses}
                {p.blocked && p.blockedReason && ` · ${u.reasonLabel}: ${p.blockedReason}`}
              </p>
              {p.id !== user.id && !p.admin && (
                <div className="pt-1">
                  {p.blocked ? (
                    <ItemButton action={userBlockAction} op="unblock" id={p.id} label={u.unblock} errors={errs} />
                  ) : (
                    <BlockUser action={userBlockAction} id={p.id} t={{ block: u.block, reason: u.reason, blockConfirm: u.blockConfirm.replace("{name}", p.name), cancel: u.cancel }} errors={errs} />
                  )}{" "}
                  <ItemButton action={userBlockAction} op="delete" id={p.id} label={u.delete} tone="danger" confirmText={u.deleteConfirm.replace("{name}", p.name).replace("{email}", p.email)} errors={errs} />
                </div>
              )}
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
