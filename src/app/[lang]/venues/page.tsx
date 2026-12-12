import Link from "next/link";
import { Suspense } from "react";
import { connection } from "next/server";
import { notFound } from "next/navigation";
import { hasLocale } from "@/i18n/config";
import { getDictionary, type Dictionary } from "@/i18n/dictionaries";
import { PageShell } from "@/components/PageShell";
import { listVenues } from "@/server/venues/service";

// Openbare gids: Okey-zaken zoeken op naam of plaats, met live vrije tafels.
export default async function VenuesPage({ params, searchParams }: PageProps<"/[lang]/venues">) {
  const { lang } = await params;
  if (!hasLocale(lang)) notFound();
  const dict = await getDictionary(lang);
  return (
    <PageShell lang={lang} title={dict.venue.findTitle} narrow={false}>
      <Suspense fallback={<p className="text-muted">…</p>}>
        <Results lang={lang} t={dict.venue} searchParams={searchParams} />
      </Suspense>
    </PageShell>
  );
}

async function Results({ lang, t, searchParams }: { lang: string; t: Dictionary["venue"]; searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await connection();
  const sp = await searchParams;
  const q = typeof sp.q === "string" ? sp.q.slice(0, 60) : "";
  const list = await listVenues(q);
  return (
    <div className="space-y-5">
      <p className="text-muted">{t.findLead}</p>
      <form method="get" role="search" className="flex gap-2">
        <input name="q" defaultValue={q} maxLength={60} placeholder={t.searchPh} aria-label={t.search} className="min-h-12 min-w-0 flex-1 rounded-2xl border border-black/15 bg-white px-4" />
        <button className="min-h-12 shrink-0 rounded-2xl bg-navy px-5 font-bold text-white">{t.search}</button>
      </form>
      <p className="text-sm text-muted">{q ? t.results.replace("{n}", String(list.length)).replace("{q}", q) : t.allVenues.replace("{n}", String(list.length))}</p>
      {list.length === 0 ? (
        <p className="rounded-3xl bg-white p-5 ring-1 ring-black/5">{t.noneFound}</p>
      ) : (
        <ul className="grid gap-3 sm:grid-cols-2">
          {list.map((v) => (
            <li key={v.id}>
              <Link href={`/${lang}/v/${v.id}`} className="block h-full overflow-hidden rounded-3xl bg-white ring-1 ring-black/5 hover:ring-purple">
                {/* eslint-disable-next-line @next/next/no-img-element -- eigen afbeeldings-API */}
                {v.cover && <img src={`/api/img/${v.cover}`} alt="" loading="lazy" className="aspect-[16/7] w-full object-cover" />}
                <div className="space-y-2 p-5">
                <div className="flex items-center justify-between gap-2">
                  <span className="flex items-center gap-2 text-lg font-extrabold">
                    {/* eslint-disable-next-line @next/next/no-img-element -- eigen afbeeldings-API */}
                    {v.logo && <img src={`/api/img/${v.logo}`} alt="" className="h-9 w-9 rounded-xl object-contain ring-1 ring-black/5" />}
                    {v.name}
                  </span>
                  <span className={`shrink-0 rounded-full px-2 py-0.5 text-xs font-bold ${v.openNow ? "bg-green-100 text-green-900" : "bg-black/5 text-muted"}`}>{v.openNow ? t.openNow : t.closedNow}</span>
                </div>
                {v.city && <p className="text-sm text-muted">📍 {v.city}</p>}
                {v.description && <p className="text-sm">{v.description}</p>}
                <p className="text-sm font-semibold">
                  {v.tables.total > 0 && (v.openNow ? `🟢 ${t.freeTables.replace("{free}", String(v.tables.free)).replace("{total}", String(v.tables.total))}` : `🎲 ${t.tablesN.replace("{n}", String(v.tables.total))}`)}
                  {v.reservations && ` · 📅 ${t.canBook}`}
                </p>
                </div>
              </Link>
            </li>
          ))}
        </ul>
      )}
      <p className="pt-4 text-center text-sm text-muted">
        {t.ownerCta}{" "}
        <a href={`/${lang}/business`} className="font-bold text-purple underline">{t.ownerLink}</a>
      </p>
    </div>
  );
}
