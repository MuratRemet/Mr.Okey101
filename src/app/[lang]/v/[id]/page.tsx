import { Suspense } from "react";
import { connection } from "next/server";
import { notFound } from "next/navigation";
import { hasLocale } from "@/i18n/config";
import { getDictionary, type Dictionary } from "@/i18n/dictionaries";
import { PageShell } from "@/components/PageShell";
import { getVenue } from "@/server/venues/service";
import { money } from "@/lib/money";

// Openbare profielpagina van een zaak: info, openingstijden, live tafels, menukaart, reserveren, toernooien, sparen.
export default function VenuePage({ params }: PageProps<"/[lang]/v/[id]">) {
  return (
    <Suspense fallback={<p className="p-6 text-muted">…</p>}>
      <Page params={params} />
    </Suspense>
  );
}

async function Page({ params }: { params: Promise<{ lang: string; id: string }> }) {
  const { lang, id } = await params;
  if (!hasLocale(lang)) notFound();
  const dict = await getDictionary(lang);
  await connection();
  const v = await getVenue(id);
  if (!v) notFound();
  return (
    <PageShell lang={lang} title={v.name} narrow={false}>
      <Venue v={v} lang={lang} dict={dict} />
    </PageShell>
  );
}

type V = NonNullable<Awaited<ReturnType<typeof getVenue>>>;

function Venue({ v, lang, dict }: { v: V; lang: string; dict: Dictionary }) {
  const t = dict.venue;
  const p = v.profile;
  const card = "rounded-3xl bg-white p-5 ring-1 ring-black/5";
  const addr = [p.address, [p.postalCode, p.city].filter(Boolean).join(" ")].filter(Boolean).join(", ");
  const days = dict.res.settings.days;
  const today = new Date().toLocaleDateString("en-US", { weekday: "short", timeZone: v.timezone });
  const todayIdx = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].indexOf(today);
  return (
    <div className="space-y-5">
      {v.photos.length > 0 && (
        <div className="-mx-5 flex snap-x snap-mandatory gap-2 overflow-x-auto px-5 pb-1 sm:mx-0 sm:px-0" aria-label={t.photosTitle}>
          {v.photos.map((id, i) => (
            // eslint-disable-next-line @next/next/no-img-element -- eigen afbeeldings-API
            <img key={id} src={`/api/img/${id}`} alt={`${v.name} ${i + 1}`} loading={i ? "lazy" : "eager"} className="aspect-[4/3] w-[85%] shrink-0 snap-center rounded-3xl object-cover sm:w-[48%]" />
          ))}
        </div>
      )}
      <div className="space-y-2">
        <div className="flex flex-wrap items-center gap-2">
          {/* eslint-disable-next-line @next/next/no-img-element -- eigen afbeeldings-API */}
          {v.logo && <img src={`/api/img/${v.logo}`} alt="" className="h-14 w-14 rounded-2xl bg-white object-contain ring-1 ring-black/5" />}
          <h2 className="text-3xl font-extrabold">{v.name}</h2>
          <span className={`rounded-full px-3 py-1 text-sm font-bold ${v.openNow ? "bg-green-100 text-green-900" : "bg-black/5 text-muted"}`}>{v.openNow ? t.openNow : t.closedNow}</span>
        </div>
        {p.description && <p className="whitespace-pre-line text-lg">{p.description}</p>}
      </div>

      {v.tables.total > 0 && (
        <section className="grid grid-cols-3 gap-3" aria-label={t.liveTables}>
          <div className="rounded-3xl bg-green-600 p-4 text-white">
            <div className="text-xs font-semibold text-white/80">{t.free}</div>
            <div className="text-3xl font-extrabold tabular-nums">{v.openNow ? v.tables.free : "–"}</div>
          </div>
          <div className="rounded-3xl bg-navy p-4 text-white">
            <div className="text-xs font-semibold text-white/70">{t.playing}</div>
            <div className="text-3xl font-extrabold tabular-nums">{v.tables.playing}</div>
          </div>
          <div className="rounded-3xl bg-white p-4 ring-1 ring-black/5">
            <div className="text-xs font-semibold text-muted">{t.total}</div>
            <div className="text-3xl font-extrabold tabular-nums">{v.tables.total}</div>
          </div>
        </section>
      )}

      <div className="flex flex-wrap gap-2">
        {v.reservations && (
          <a href={`/${lang}/r/${v.id}`} className="inline-flex min-h-14 items-center rounded-2xl bg-orange px-6 text-lg font-extrabold text-navy">📅 {t.book}</a>
        )}
        {addr && (
          <a href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${v.name}, ${addr}`)}`} target="_blank" rel="noreferrer" className="inline-flex min-h-14 items-center rounded-2xl px-5 font-bold ring-1 ring-black/10">🗺 {t.route}</a>
        )}
        {p.phone && <a href={`tel:${p.phone.replace(/\s/g, "")}`} className="inline-flex min-h-14 items-center rounded-2xl px-5 font-bold ring-1 ring-black/10">📞 {t.call}</a>}
      </div>

      <div className="grid gap-5 lg:grid-cols-2">
        <section className={card} aria-labelledby="info-h">
          <h3 id="info-h" className="mb-3 text-xl font-extrabold">{t.info}</h3>
          <dl className="space-y-2 text-sm">
            {addr && (
              <div>
                <dt className="font-bold">{t.address}</dt>
                <dd>{addr}</dd>
              </div>
            )}
            {p.phone && (
              <div>
                <dt className="font-bold">{t.phone}</dt>
                <dd>{p.phone}</dd>
              </div>
            )}
            {p.website && (
              <div>
                <dt className="font-bold">{t.website}</dt>
                <dd>
                  <a href={p.website} target="_blank" rel="noreferrer nofollow" className="break-all text-purple underline">{p.website.replace(/^https?:\/\//, "").replace(/\/$/, "")}</a>
                </dd>
              </div>
            )}
            {p.instagram && (
              <div>
                <dt className="font-bold">Instagram</dt>
                <dd>
                  <a href={`https://instagram.com/${p.instagram}`} target="_blank" rel="noreferrer nofollow" className="text-purple underline">@{p.instagram}</a>
                </dd>
              </div>
            )}
          </dl>
          <h4 className="mb-1 mt-4 font-extrabold">{t.hours}</h4>
          <table className="w-full text-sm">
            <tbody>
              {[1, 2, 3, 4, 5, 6, 0].map((d) => (
                <tr key={d} className={d === todayIdx ? "font-bold" : ""}>
                  <td className="py-0.5 pr-3">{days[d]}</td>
                  <td className="py-0.5 tabular-nums">{p.hours[d] ? `${p.hours[d]!.open} – ${p.hours[d]!.close}` : t.closed}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>

        <div className="space-y-5">
          {v.tournaments.length > 0 && (
            <section className={card} aria-labelledby="tour-h">
              <h3 id="tour-h" className="mb-2 text-xl font-extrabold">🏆 {dict.tour.title}</h3>
              <ul className="space-y-2">
                {v.tournaments.map((x) => (
                  <li key={x.id}>
                    <a href={`/${lang}/tournament/${x.id}`} className="flex min-h-12 items-center justify-between rounded-2xl px-4 font-bold ring-1 ring-black/10">
                      {x.name} <span className="text-sm font-semibold text-muted">{dict.tour.status[x.status]} →</span>
                    </a>
                  </li>
                ))}
              </ul>
            </section>
          )}
          {v.loyalty && (
            <section className={card} aria-labelledby="loy-h">
              <h3 id="loy-h" className="mb-1 text-xl font-extrabold">⭐ {t.loyaltyTitle}</h3>
              <p className="mb-2 text-sm text-muted">{t.loyaltyLead.replace("{game}", String(v.loyalty.perGame)).replace("{euro}", String(v.loyalty.perEuro))}</p>
              <ul className="space-y-1 text-sm">
                {v.loyalty.rewards.map((r, i) => (
                  <li key={i} className="flex justify-between">
                    <span>🎁 {r.name}</span>
                    <span className="font-bold tabular-nums">⭐ {r.cost}</span>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>
      </div>

      {v.menu.length > 0 && (
        <section className={card} aria-labelledby="menu-h">
          <h3 id="menu-h" className="mb-3 text-xl font-extrabold">🍵 {t.menu}</h3>
          <div className="grid gap-5 sm:grid-cols-2">
            {v.menu.map((c) => (
              <div key={c.name}>
                <h4 className="mb-1 font-extrabold">{c.name}</h4>
                <ul className="space-y-1">
                  {c.items.map((i) => (
                    <li key={i.name} className="flex justify-between gap-3 text-sm">
                      <span>
                        {i.name}
                        {i.description && <span className="block text-xs text-muted">{i.description}</span>}
                      </span>
                      <span className="shrink-0 font-semibold tabular-nums">{money(i.priceCents, v.currency, lang)}</span>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
