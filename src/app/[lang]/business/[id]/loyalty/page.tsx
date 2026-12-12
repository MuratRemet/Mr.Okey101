import Link from "next/link";
import { Suspense } from "react";
import { notFound, redirect } from "next/navigation";
import { hasLocale } from "@/i18n/config";
import { getDictionary, type Dictionary } from "@/i18n/dictionaries";
import { PageShell } from "@/components/PageShell";
import { ActionForm, ItemButton } from "@/components/business/ActionForm";
import { RedeemButton } from "@/components/loyalty/RedeemButton";
import { getCurrentUser } from "@/server/auth/session";
import { AccessDenied } from "@/server/business/service";
import { can } from "@/server/business/permissions";
import { findCustomer, getLoyaltyAdmin } from "@/server/loyalty/service";
import { loyaltyAction } from "../../loyalty-actions";

export default function LoyaltyPage({ params, searchParams }: PageProps<"/[lang]/business/[id]/loyalty">) {
  return (
    <Suspense fallback={<p className="p-6 text-muted">…</p>}>
      <Page params={params} searchParams={searchParams} />
    </Suspense>
  );
}

type SP = Promise<Record<string, string | string[] | undefined>>;
async function Page({ params, searchParams }: { params: Promise<{ lang: string; id: string }>; searchParams: SP }) {
  const { lang } = await params;
  if (!hasLocale(lang)) notFound();
  const dict = await getDictionary(lang);
  return (
    <PageShell lang={lang} title={dict.loyal.title} narrow={false}>
      <Manage params={params} searchParams={searchParams} dict={dict} />
    </PageShell>
  );
}

const fmt = (iso: string, lang: string) => new Date(iso).toLocaleString(lang, { dateStyle: "short", timeStyle: "short", timeZone: "Europe/Amsterdam" });

async function Manage({ params, searchParams, dict }: { params: Promise<{ lang: string; id: string }>; searchParams: SP; dict: Dictionary }) {
  const user = await getCurrentUser();
  const { lang, id } = await params;
  if (!user) redirect(`/${lang}/account/login?next=/${lang}/business/${id}/loyalty`);
  const sp = await searchParams;
  const q = typeof sp.q === "string" ? sp.q.slice(0, 254) : "";
  let data, customer;
  try {
    data = await getLoyaltyAdmin(user.id, id);
    customer = q ? await findCustomer(user.id, id, q) : null;
  } catch (e) {
    if (e instanceof AccessDenied) notFound();
    throw e;
  }
  const t = dict.loyal;
  const errors = { ...dict.business.errors, ...t.errors };
  const act = loyaltyAction.bind(null, lang, id);
  const card = "rounded-3xl bg-white p-5 ring-1 ring-black/5";
  const canEdit = can(data.role, "business.edit");
  const s = data.settings;
  const active = data.rewards.filter((r) => r.active);
  const num = (name: keyof typeof s, label: string, max: number) => (
    <label className="block">
      <span className="mb-1 block text-sm font-bold">{label}</span>
      <input name={name} type="number" min={0} max={max} defaultValue={Number(s[name])} className="min-h-11 w-24 rounded-xl border border-black/15 px-3" />
    </label>
  );
  return (
    <div className="space-y-6">
      <div>
        <Link href={`/${lang}/business/${id}`} className="text-sm font-semibold text-purple">← {data.name}</Link>
        <h2 className="text-2xl font-extrabold">{t.heading.replace("{business}", data.name)}</h2>
        {!s.enabled && <p className="mt-2 rounded-2xl bg-orange/10 px-4 py-3 text-sm">{t.offNote}</p>}
      </div>

      <ul className="grid grid-cols-3 gap-3">
        {(["members", "issued", "redeemed"] as const).map((k) => (
          <li key={k} className="rounded-3xl bg-navy p-4 text-white">
            <div className="text-xs font-semibold text-white/70">{t.stats[k]}</div>
            <div className="text-2xl font-extrabold tabular-nums">{data.stats[k]}</div>
          </li>
        ))}
      </ul>

      <section className={card} aria-labelledby="find-h">
        <h3 id="find-h" className="mb-1 text-xl font-extrabold">{t.findTitle}</h3>
        <p className="mb-3 text-sm text-muted">{t.findLead}</p>
        <form method="get" className="flex gap-2" role="search">
          <input name="q" defaultValue={q} maxLength={254} placeholder={t.findPh} aria-label={t.findTitle} className="min-h-12 min-w-0 flex-1 rounded-2xl border border-black/15 px-4 font-mono uppercase placeholder:normal-case" />
          <button className="min-h-12 shrink-0 rounded-2xl bg-navy px-4 font-bold text-white">{t.find}</button>
        </form>
        {q && !customer && <p className="mt-3 font-semibold text-red-800">{t.notFound}</p>}
        {customer && (
          <div className="mt-4 space-y-4 rounded-2xl bg-black/5 p-4">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <p className="text-lg font-extrabold">{customer.name} <span className="font-mono text-sm text-muted">{customer.code}</span></p>
              <p className="text-3xl font-extrabold text-purple tabular-nums">⭐ {customer.points}</p>
            </div>
            {active.length > 0 && (
              <div className="flex flex-wrap gap-2">
                {active.map((r) => (
                  <RedeemButton key={r.id} action={act} rewardId={r.id} customerId={customer.id} label={`${r.name} · ${r.cost}`} disabled={customer.points < r.cost} confirmText={t.redeemConfirm.replace("{reward}", r.name).replace("{name}", customer.name)} errors={errors} done={t.redeemed} />
                ))}
              </div>
            )}
            <ActionForm action={act} submitLabel={t.adjust} busyLabel={dict.auth.busy} messages={{ saved: t.adjusted }} errors={errors} className="flex flex-wrap items-end gap-2">
              <input type="hidden" name="op" value="adjust" />
              <input type="hidden" name="customer" value={customer.id} />
              <label className="block">
                <span className="mb-1 block text-xs font-bold">{t.points}</span>
                <input name="points" type="number" required min={-10000} max={10000} placeholder="+10 / -10" className="min-h-11 w-24 rounded-xl border border-black/15 px-3" />
              </label>
              <label className="block">
                <span className="mb-1 block text-xs font-bold">{t.reason}</span>
                <input name="note" required maxLength={120} className="min-h-11 w-48 rounded-xl border border-black/15 px-3" />
              </label>
            </ActionForm>
            {customer.history.length > 0 && (
              <ul className="space-y-1 text-sm">
                {customer.history.map((h, i) => (
                  <li key={i} className="flex justify-between gap-2">
                    <span>{fmt(h.at, lang)} · {t.reasons[h.reason]}{h.note && ` · ${h.note}`}</span>
                    <span className={`font-bold tabular-nums ${h.points < 0 ? "text-red-700" : "text-green-800"}`}>{h.points > 0 ? `+${h.points}` : h.points}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
      </section>

      <section className={card} aria-labelledby="rw-h">
        <h3 id="rw-h" className="mb-3 text-xl font-extrabold">{t.rewardsTitle}</h3>
        {data.rewards.length === 0 ? (
          <p className="mb-3 text-muted">{t.noRewards}</p>
        ) : (
          <ul className="mb-4 divide-y divide-black/5">
            {data.rewards.map((r) => (
              <li key={r.id} className={`flex items-center justify-between gap-2 py-2 ${r.active ? "" : "opacity-50"}`}>
                <span className="font-semibold">🎁 {r.name}</span>
                <span className="flex items-center gap-2">
                  <span className="font-bold tabular-nums">⭐ {r.cost}</span>
                  {canEdit && <ItemButton action={act} op={r.active ? "hideReward" : "showReward"} id={r.id} label={r.active ? t.hide : t.show} errors={errors} />}
                </span>
              </li>
            ))}
          </ul>
        )}
        {canEdit && (
          <ActionForm action={act} submitLabel={t.addReward} busyLabel={dict.auth.busy} messages={{ saved: t.saved }} errors={errors} className="flex flex-wrap items-end gap-2">
            <input type="hidden" name="op" value="addReward" />
            <label className="block">
              <span className="mb-1 block text-xs font-bold">{t.rewardName}</span>
              <input name="name" required maxLength={80} placeholder={t.rewardPh} className="min-h-11 w-56 rounded-xl border border-black/15 px-3" />
            </label>
            <label className="block">
              <span className="mb-1 block text-xs font-bold">{t.cost}</span>
              <input name="cost" type="number" required min={1} max={100000} defaultValue={100} className="min-h-11 w-24 rounded-xl border border-black/15 px-3" />
            </label>
          </ActionForm>
        )}
      </section>

      {canEdit && (
        <section className={card} aria-labelledby="set-h">
          <h3 id="set-h" className="mb-3 text-xl font-extrabold">{t.settingsTitle}</h3>
          <ActionForm action={act} submitLabel={t.save} busyLabel={dict.auth.busy} messages={{ saved: t.saved }} errors={errors} className="space-y-4">
            <input type="hidden" name="op" value="settings" />
            <label className="flex items-center gap-3 text-lg font-bold">
              <input type="checkbox" name="enabled" defaultChecked={s.enabled} className="h-6 w-6" /> {t.enabled}
            </label>
            <div className="grid grid-cols-2 gap-4 sm:grid-cols-3">
              {num("pointsPerGame", t.f.perGame, 1000)}
              {num("pointsPerWin", t.f.perWin, 1000)}
              {num("pointsPerEuro", t.f.perEuro, 100)}
              {num("pointsPerTournament", t.f.perTournament, 1000)}
              {num("minHands", t.f.minHands, 20)}
              {num("maxGamesPerDay", t.f.maxGames, 50)}
            </div>
            <p className="text-xs text-muted">{t.f.note}</p>
          </ActionForm>
        </section>
      )}
    </div>
  );
}
