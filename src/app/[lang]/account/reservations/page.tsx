import { Suspense } from "react";
import { notFound, redirect } from "next/navigation";
import { hasLocale } from "@/i18n/config";
import { getDictionary, type Dictionary } from "@/i18n/dictionaries";
import { PageShell } from "@/components/PageShell";
import { ItemButton } from "@/components/business/ActionForm";
import { getCurrentUser } from "@/server/auth/session";
import { listMyReservations } from "@/server/reservations/service";
import { cancelMyReservationAction } from "./actions";

export default async function MyReservationsPage({ params }: PageProps<"/[lang]/account/reservations">) {
  const { lang } = await params;
  if (!hasLocale(lang)) notFound();
  const dict = await getDictionary(lang);
  return (
    <PageShell lang={lang} title={dict.res.myReservations}>
      <Suspense fallback={<p>{dict.auth.loading}</p>}>
        <List lang={lang} dict={dict} />
      </Suspense>
    </PageShell>
  );
}

async function List({ lang, dict }: { lang: string; dict: Dictionary }) {
  const user = await getCurrentUser();
  if (!user) redirect(`/${lang}/account/login?next=/${lang}/account/reservations`);
  const rows = await listMyReservations(user.id);
  const t = dict.res;
  const fmt = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString(lang, { weekday: "short", day: "numeric", month: "long", timeZone: "UTC" });
  const upcoming = rows.filter((r) => r.upcoming).reverse();
  const past = rows.filter((r) => !r.upcoming);
  const item = (r: (typeof rows)[number]) => (
    <li key={r.id} className="space-y-1 rounded-3xl bg-white p-5 ring-1 ring-black/5">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <p className="text-lg font-extrabold">{r.business}</p>
        <span className="rounded-full bg-black/5 px-2 py-0.5 text-xs font-bold">{t.status[r.status]}</span>
      </div>
      <p className="tabular-nums">
        📅 {fmt(r.date)} · {r.time}–{r.end} · 👥 {r.party}
        {r.table && ` · ${t.table} ${r.table}`}
      </p>
      <div className="flex flex-wrap gap-2 pt-1">
        {r.canCancel && <ItemButton action={cancelMyReservationAction} op="cancel" id={r.id} label={t.cancelMine} tone="danger" confirmText={t.cancelMineConfirm} errors={t.errors} />}
        <a href={`/${lang}/r/${r.businessId}`} className="min-h-10 rounded-xl px-3 py-2 text-sm font-semibold text-purple">{t.bookAgain}</a>
      </div>
    </li>
  );
  return (
    <div className="space-y-6">
      <section aria-labelledby="up-h" className="space-y-3">
        <h2 id="up-h" className="text-xl font-extrabold">{t.upcoming}</h2>
        {upcoming.length ? <ul className="space-y-3">{upcoming.map(item)}</ul> : <p className="text-muted">{t.noneMine}</p>}
      </section>
      {past.length > 0 && (
        <section aria-labelledby="past-h" className="space-y-3">
          <h2 id="past-h" className="text-xl font-extrabold">{t.past}</h2>
          <ul className="space-y-3 opacity-80">{past.map(item)}</ul>
        </section>
      )}
    </div>
  );
}
