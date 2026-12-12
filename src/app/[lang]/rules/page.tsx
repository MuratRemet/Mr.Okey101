import { notFound } from "next/navigation";
import { hasLocale } from "@/i18n/config";
import { getDictionary } from "@/i18n/dictionaries";
import { PageShell } from "@/components/PageShell";
import { okey101TeamsArena as r, type ExtraPenaltyKind, type FinishType } from "@/server/game-engine";

// Spelregels (MP2 §10/§12): gegenereerd uit de centrale regelset, dus altijd gelijk aan wat de app rekent.
export default async function RulesPage({ params }: PageProps<"/[lang]/rules">) {
  const { lang } = await params;
  if (!hasLocale(lang)) notFound();
  const dict = await getDictionary(lang);
  const t = dict.rules;
  const s = dict.score;
  const fill = (x: string, v: Record<string, string | number>) => x.replace(/\{(\w+)\}/g, (_, k: string) => String(v[k] ?? ""));
  const card = "rounded-3xl bg-white p-5 ring-1 ring-black/5";
  const yn = (b: boolean) => (b ? `✓ ${t.yes}` : `✕ ${t.no}`);
  return (
    <PageShell lang={lang} title={t.title}>
      <div className="space-y-4">
        <h2 className="text-2xl font-extrabold">{t.heading}</h2>
        <p className="text-muted">{t.lead}</p>
        <section className={card}>
          <h3 className="mb-2 text-lg font-extrabold">{t.basics}</h3>
          <ul className="list-disc space-y-1 pl-5">
            <li>{fill(t.tiles, { n: r.tilesPerPlayer, s: r.tilesForStarter })}</li>
            <li>{fill(t.opening, { n: r.openingMinimum })}</li>
            <li>{fill(t.pairs, { n: r.pairsToOpen })}</li>
            <li>{fill(t.hands, { n: r.handsPerMatch, m: r.matchesToWinSeries })}</li>
            <li>{t.okeyExplain}</li>
          </ul>
        </section>
        <section className={card}>
          <h3 className="mb-2 text-lg font-extrabold">{t.penalties}</h3>
          <dl className="divide-y divide-black/5">
            {([["unopenedPenalty", r.unopenedPenalty], ["okeyLeftPenalty", r.okeyLeftPenalty], ["pairsOpenerMultiplier", `×${r.pairsOpenerMultiplier}`], ["finishBonusBase", `−${r.finishBonusBase}`], ["pairsFinisherBonusMultiplier", `×${r.pairsFinisherBonusMultiplier}`]] as const).map(([k, v]) => (
              <div key={k} className="flex justify-between gap-3 py-2">
                <dt>{s.rules[k]}</dt>
                <dd className="font-bold tabular-nums">{v}</dd>
              </div>
            ))}
          </dl>
        </section>
        <section className={card}>
          <h3 className="mb-2 text-lg font-extrabold">{t.finish}</h3>
          <table className="w-full text-left">
            <thead>
              <tr className="text-sm text-muted">
                <th className="py-1 font-semibold">{t.finishCol}</th>
                <th className="py-1 text-right font-semibold">{t.multCol}</th>
              </tr>
            </thead>
            <tbody>
              {(Object.keys(r.finishMultipliers) as FinishType[]).map((f) => (
                <tr key={f} className="border-t border-black/5">
                  <td className="py-2">{s.finishTypes[f]}</td>
                  <td className="py-2 text-right font-bold">×{r.finishMultipliers[f]}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
        <section className={card}>
          <h3 className="mb-2 text-lg font-extrabold">{t.extra}</h3>
          <dl className="divide-y divide-black/5">
            {(Object.keys(r.extraPenalties) as ExtraPenaltyKind[]).map((k) => (
              <div key={k} className="flex justify-between gap-3 py-2">
                <dt>{s.extraKinds[k]}</dt>
                <dd className="font-bold tabular-nums">+{r.extraPenalties[k]}</dd>
              </div>
            ))}
          </dl>
        </section>
        <section className={card}>
          <h3 className="mb-2 text-lg font-extrabold">{t.options}</h3>
          <dl className="divide-y divide-black/5">
            {(["multiplyUnopenedPenalty", "pairsFinisherMultipliesPenalties", "clearFinisherPartner", "multiplyExtraPenalties", "clearExtraPenaltiesOfPartner", "allowTieExtraHand", "allowVoidHand"] as const).map((k) => (
              <div key={k} className="flex justify-between gap-3 py-2">
                <dt>{s.rules[k]}</dt>
                <dd className="shrink-0 font-bold">{yn(r[k])}</dd>
              </div>
            ))}
          </dl>
        </section>
        <p className="text-sm text-muted">{t.adjustable}</p>
      </div>
    </PageShell>
  );
}
