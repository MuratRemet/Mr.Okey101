import Link from "next/link";
import { Suspense } from "react";
import { notFound, redirect } from "next/navigation";
import { hasLocale } from "@/i18n/config";
import { getDictionary, type Dictionary } from "@/i18n/dictionaries";
import { PageShell } from "@/components/PageShell";
import { GameList } from "@/components/history/GameList";
import { getCurrentUser } from "@/server/auth/session";
import { isDatabaseConfigured } from "@/server/db";
import { getMyHistory } from "@/server/history/service";

export default async function MyGamesPage({ params }: PageProps<"/[lang]/account/games">) {
  const { lang } = await params;
  if (!hasLocale(lang)) notFound();
  const dict = await getDictionary(lang);
  return (
    <PageShell lang={lang} title={dict.history.myGames}>
      <Suspense fallback={<p>{dict.auth.loading}</p>}>
        <MyGames lang={lang} dict={dict} />
      </Suspense>
    </PageShell>
  );
}

async function MyGames({ lang, dict }: { lang: string; dict: Dictionary }) {
  const user = await getCurrentUser();
  if (!user) redirect(`/${lang}/account/login?next=/${lang}/account/games`);
  const t = dict.history;
  if (!isDatabaseConfigured()) return <p>{dict.business.errors.unavailable}</p>;
  const { games, stats } = await getMyHistory(user.id);
  const tile = (label: string, value: string | number) => (
    <li className="rounded-3xl bg-navy p-4 text-white">
      <div className="text-xs font-semibold text-white/70">{label}</div>
      <div className="text-3xl font-extrabold tabular-nums">{value}</div>
    </li>
  );
  return (
    <div className="space-y-6">
      <Link href={`/${lang}/account`} className="text-sm font-semibold text-purple">← {dict.auth.account}</Link>
      <p className="text-muted">{t.myLead}</p>
      <ul className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {tile(t.stats.games, stats.games)}
        {tile(t.stats.won, stats.won)}
        {tile(t.stats.winRate, `${stats.winRate}%`)}
        {tile(t.stats.finishes, stats.finishes)}
      </ul>
      <p className="text-sm text-muted">
        {t.stats.lost}: {stats.lost} · {t.stats.draws}: {stats.draws} · {t.stats.hands}: {stats.hands} · {t.stats.okeyFinishes}: {stats.okeyFinishes}
      </p>
      <GameList games={games} t={t} lang={lang} />
      <p className="text-xs text-muted">{t.guestNote}</p>
    </div>
  );
}
