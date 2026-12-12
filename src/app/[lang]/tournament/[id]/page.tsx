import { Suspense } from "react";
import { connection } from "next/server";
import { notFound } from "next/navigation";
import { hasLocale } from "@/i18n/config";
import { getDictionary, type Dictionary } from "@/i18n/dictionaries";
import { PageShell } from "@/components/PageShell";
import { ActionForm, ItemButton } from "@/components/business/ActionForm";
import { AutoRefresh } from "@/components/business/AutoRefresh";
import { Rounds, STATUS_CLS, StandingsTable } from "@/components/tournaments/Rounds";
import { getCurrentUser } from "@/server/auth/session";
import { getTournamentPublic } from "@/server/tournaments/service";
import { tournamentPlayerAction } from "./actions";

// Openbare toernooipagina: info, inschrijven, schema en stand (ververst vanzelf).
export default function PublicTournamentPage({ params }: PageProps<"/[lang]/tournament/[id]">) {
  return (
    <Suspense fallback={<p className="p-6 text-muted">…</p>}>
      <Page params={params} />
    </Suspense>
  );
}

async function Page({ params }: { params: Promise<{ lang: string; id: string }> }) {
  const { lang } = await params;
  if (!hasLocale(lang)) notFound();
  const dict = await getDictionary(lang);
  return (
    <PageShell lang={lang} title={dict.tour.title} narrow={false}>
      <View params={params} dict={dict} />
    </PageShell>
  );
}

async function View({ params, dict }: { params: Promise<{ lang: string; id: string }>; dict: Dictionary }) {
  const { lang, id } = await params;
  await connection();
  const user = await getCurrentUser();
  const v = await getTournamentPublic(id, user);
  if (!v) notFound();
  const t = dict.tour;
  const act = tournamentPlayerAction.bind(null, id);
  const errors = { ...t.errors, ...t.regErrors };
  const card = "rounded-3xl bg-white p-5 ring-1 ring-black/5";
  const full = v.entries.length >= v.maxEntries;
  return (
    <div className="space-y-6">
      {(v.status === "running" || v.status === "open") && <AutoRefresh seconds={20} channel={`tour:${id}`} />}
      <div>
        <p className="text-sm font-semibold text-purple">{v.businessName}</p>
        <div className="flex flex-wrap items-baseline gap-2">
          <h2 className="text-3xl font-extrabold">🏆 {v.name}</h2>
          <span className={`rounded-full px-2 py-0.5 text-xs font-bold ${STATUS_CLS[v.status]}`}>{t.status[v.status]}</span>
        </div>
        <p className="text-muted">
          {t.formats[v.format]} · {v.teamSize === 2 ? t.pairs : t.solo}
          {v.startsAt && ` · 📅 ${new Date(`${v.startsAt.date}T12:00:00Z`).toLocaleDateString(lang, { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" })} ${v.startsAt.time}`}
        </p>
        {v.info && <p className="mt-3 whitespace-pre-line rounded-2xl bg-black/5 px-4 py-3">{v.info}</p>}
      </div>

      {v.champion && <p className="rounded-3xl bg-purple p-5 text-2xl font-extrabold text-white">🏆 {t.champion.replace("{name}", v.champion)}</p>}

      {v.status === "open" && (
        <section className={card} aria-labelledby="reg-h">
          <h3 id="reg-h" className="mb-2 text-xl font-extrabold">{t.register}</h3>
          {v.myEntryId ? (
            <div className="space-y-2">
              <p className="font-semibold text-green-800">✓ {t.youAreIn}</p>
              <ItemButton action={act} op="withdraw" id={id} label={t.withdraw} tone="danger" confirmText={t.withdrawConfirm} errors={errors} />
            </div>
          ) : !v.settings.selfRegister ? (
            <p className="text-muted">{t.regByVenue}</p>
          ) : full ? (
            <p className="font-semibold">{t.regErrors.full}</p>
          ) : !user ? (
            <div className="flex flex-wrap gap-2">
              <a href={`/${lang}/account/login?next=/${lang}/tournament/${id}`} className="inline-flex min-h-12 items-center rounded-2xl bg-navy px-5 font-bold text-white">{dict.res.login}</a>
              <a href={`/${lang}/account/register?next=/${lang}/tournament/${id}`} className="inline-flex min-h-12 items-center rounded-2xl px-5 font-bold ring-1 ring-black/10">{dict.res.register}</a>
            </div>
          ) : (
            <ActionForm action={act} submitLabel={t.registerSubmit} busyLabel={dict.auth.busy} messages={{ registered: t.youAreIn }} errors={errors} className="flex flex-wrap items-end gap-2">
              <input type="hidden" name="op" value="register" />
              <p className="w-full text-sm">{t.regAs.replace("{name}", user.displayName)}</p>
              {v.teamSize === 2 && (
                <>
                  <label className="block">
                    <span className="mb-1 block text-xs font-bold">{t.partner}</span>
                    <input name="partner" required maxLength={40} className="min-h-11 w-40 rounded-xl border border-black/15 px-3" />
                  </label>
                  <label className="block">
                    <span className="mb-1 block text-xs font-bold">{t.teamName}</span>
                    <input name="teamName" maxLength={60} placeholder={t.optional} className="min-h-11 w-40 rounded-xl border border-black/15 px-3" />
                  </label>
                </>
              )}
            </ActionForm>
          )}
        </section>
      )}

      <section className={card} aria-labelledby="ent-h">
        <h3 id="ent-h" className="mb-2 text-xl font-extrabold">{t.entriesTitle.replace("{n}", String(v.entries.length)).replace("{max}", String(v.maxEntries))}</h3>
        {v.entries.length === 0 ? (
          <p className="text-muted">{t.noEntries}</p>
        ) : (
          <ol className="grid list-decimal gap-1 pl-6 sm:grid-cols-2">
            {v.entries.map((e) => (
              <li key={e.id} className={e.mine ? "font-extrabold text-purple" : ""}>
                {e.name}
                {v.teamSize === 2 && e.players.join(" & ") !== e.name && <span className="text-sm font-normal text-muted"> ({e.players.join(" & ")})</span>}
              </li>
            ))}
          </ol>
        )}
      </section>

      {v.standings && v.rounds.length > 0 && (
        <section className="space-y-3" aria-labelledby="tab-h">
          <h3 id="tab-h" className="text-xl font-extrabold">{t.standings}</h3>
          <StandingsTable v={v} t={t} />
        </section>
      )}
      {v.rounds.length > 0 && (
        <section className="space-y-3" aria-labelledby="sch-h">
          <h3 id="sch-h" className="text-xl font-extrabold">{v.format === "knockout" ? t.bracket : t.schedule}</h3>
          <Rounds v={v} t={t} />
        </section>
      )}
    </div>
  );
}
