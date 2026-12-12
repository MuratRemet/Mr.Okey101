import { Suspense } from "react";
import { notFound, redirect } from "next/navigation";
import QRCode from "qrcode";
import { hasLocale } from "@/i18n/config";
import { getDictionary, type Dictionary } from "@/i18n/dictionaries";
import { PageShell } from "@/components/PageShell";
import { getCurrentUser } from "@/server/auth/session";
import { getMyLoyalty } from "@/server/loyalty/service";

export default async function MyLoyaltyPage({ params }: PageProps<"/[lang]/account/loyalty">) {
  const { lang } = await params;
  if (!hasLocale(lang)) notFound();
  const dict = await getDictionary(lang);
  return (
    <PageShell lang={lang} title={dict.loyal.myTitle}>
      <Suspense fallback={<p>{dict.auth.loading}</p>}>
        <Cards lang={lang} dict={dict} />
      </Suspense>
    </PageShell>
  );
}

async function Cards({ lang, dict }: { lang: string; dict: Dictionary }) {
  const user = await getCurrentUser();
  if (!user) redirect(`/${lang}/account/login?next=/${lang}/account/loyalty`);
  const data = await getMyLoyalty(user.id);
  const qr = await QRCode.toDataURL(data.code, { margin: 1, width: 200 });
  const t = dict.loyal;
  return (
    <div className="space-y-6">
      <section className="rounded-3xl bg-navy p-6 text-center text-white" aria-labelledby="code-h">
        <h2 id="code-h" className="text-sm font-semibold text-white/70">{t.yourCode}</h2>
        <p className="my-2 font-mono text-4xl font-extrabold tracking-[0.2em]">{data.code}</p>
        {/* eslint-disable-next-line @next/next/no-img-element -- QR als data-URL */}
        <img src={qr} alt={t.qrAlt} width={160} height={160} className="mx-auto rounded-xl bg-white p-2" />
        <p className="mt-3 text-sm text-white/80">{t.codeHelp}</p>
      </section>
      {data.cards.length === 0 ? (
        <p className="rounded-3xl bg-white p-5 text-muted ring-1 ring-black/5">{t.noCards}</p>
      ) : (
        <ul className="space-y-3">
          {data.cards.map((c) => (
            <li key={c.businessId} className="space-y-2 rounded-3xl bg-white p-5 ring-1 ring-black/5">
              <div className="flex items-baseline justify-between gap-2">
                <p className="text-lg font-extrabold">{c.business}</p>
                <p className="text-2xl font-extrabold text-purple tabular-nums">⭐ {c.points}</p>
              </div>
              {c.rewards.map((r) => (
                <div key={r.id}>
                  <div className="flex justify-between text-sm">
                    <span>🎁 {r.name}</span>
                    <span className="font-semibold tabular-nums">{c.points >= r.cost ? `✓ ${t.ready}` : `${c.points}/${r.cost}`}</span>
                  </div>
                  <div className="h-2 overflow-hidden rounded-full bg-black/5">
                    <div className="h-full rounded-full bg-orange" style={{ width: `${Math.min(100, (c.points / r.cost) * 100)}%` }} />
                  </div>
                </div>
              ))}
            </li>
          ))}
        </ul>
      )}
      {data.history.length > 0 && (
        <section aria-labelledby="hist-h">
          <h2 id="hist-h" className="mb-2 text-xl font-extrabold">{t.history}</h2>
          <ul className="divide-y divide-black/5 rounded-3xl bg-white px-5 ring-1 ring-black/5">
            {data.history.map((h, i) => (
              <li key={i} className="flex justify-between gap-2 py-2 text-sm">
                <span>
                  {new Date(h.at).toLocaleDateString(lang, { day: "numeric", month: "short" })} · {h.business} · {t.reasons[h.reason]}
                  {h.note && ` · ${h.note}`}
                </span>
                <span className={`font-bold tabular-nums ${h.points < 0 ? "text-red-700" : "text-green-800"}`}>{h.points > 0 ? `+${h.points}` : h.points}</span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
