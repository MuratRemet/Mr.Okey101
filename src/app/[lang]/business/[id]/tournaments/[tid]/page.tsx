import Link from "next/link";
import { Suspense } from "react";
import { notFound, redirect } from "next/navigation";
import { hasLocale } from "@/i18n/config";
import { getDictionary, type Dictionary } from "@/i18n/dictionaries";
import { PageShell } from "@/components/PageShell";
import { ActionForm, ItemButton } from "@/components/business/ActionForm";
import { AutoRefresh } from "@/components/business/AutoRefresh";
import { CopyLink } from "@/components/reservations/CopyLink";
import { TournamentFields } from "@/components/tournaments/TournamentFields";
import { Rounds, STATUS_CLS, StandingsTable } from "@/components/tournaments/Rounds";
import { getCurrentUser } from "@/server/auth/session";
import { AccessDenied, InvalidInput } from "@/server/business/service";
import { getTournamentForStaff } from "@/server/tournaments/service";
import { tournamentAction } from "../../../tournament-actions";

export default function ManageTournamentPage({ params }: PageProps<"/[lang]/business/[id]/tournaments/[tid]">) {
  return (
    <Suspense fallback={<p className="p-6 text-muted">…</p>}>
      <Page params={params} />
    </Suspense>
  );
}

async function Page({ params }: { params: Promise<{ lang: string; id: string; tid: string }> }) {
  const { lang } = await params;
  if (!hasLocale(lang)) notFound();
  const dict = await getDictionary(lang);
  return (
    <PageShell lang={lang} title={dict.tour.title} narrow={false}>
      <Manage params={params} dict={dict} />
    </PageShell>
  );
}

async function Manage({ params, dict }: { params: Promise<{ lang: string; id: string; tid: string }>; dict: Dictionary }) {
  const user = await getCurrentUser();
  const { lang, id, tid } = await params;
  if (!user) redirect(`/${lang}/account/login?next=/${lang}/business/${id}/tournaments/${tid}`);
  let v;
  try {
    v = await getTournamentForStaff(user.id, tid);
  } catch (e) {
    if (e instanceof AccessDenied || e instanceof InvalidInput) notFound();
    throw e;
  }
  if (v.businessId !== id) notFound();
  const t = dict.tour;
  const errors = { ...dict.business.errors, ...t.errors };
  const act = tournamentAction.bind(null, lang, id, tid);
  const card = "rounded-3xl bg-white p-5 ring-1 ring-black/5";
  const editable = v.status === "draft" || v.status === "open";
  return (
    <div className="space-y-6">
      {v.status === "running" && <AutoRefresh seconds={20} channel={`tour:${tid}`} />}
      <div>
        <Link href={`/${lang}/business/${id}/tournaments`} className="text-sm font-semibold text-purple">← {t.title}</Link>
        <div className="flex flex-wrap items-baseline gap-2">
          <h2 className="text-2xl font-extrabold">🏆 {v.name}</h2>
          <span className={`rounded-full px-2 py-0.5 text-xs font-bold ${STATUS_CLS[v.status]}`}>{t.status[v.status]}</span>
        </div>
        <p className="text-sm text-muted">
          {t.formats[v.format]} · {v.teamSize === 2 ? t.pairs : t.solo}
          {v.startsAt && ` · ${v.startsAt.date.split("-").reverse().join("-")} ${v.startsAt.time}`}
        </p>
      </div>

      {v.champion && <p className="rounded-3xl bg-purple p-5 text-xl font-extrabold text-white">🏆 {t.champion.replace("{name}", v.champion)}</p>}

      <section className={`${card} space-y-3`} aria-labelledby="st-h">
        <h3 id="st-h" className="font-extrabold">{t.statusTitle}</h3>
        <p className="text-sm text-muted">{t.statusHelp[v.status]}</p>
        {v.status !== "draft" && <CopyLink url={v.publicUrl} copy={dict.res.copy} copied={dict.res.copied} />}
        <div className="flex flex-wrap gap-2">
          {v.status === "draft" && <ItemButton action={act} op="open" id={tid} label={`📣 ${t.ops.open}`} errors={errors} />}
          {v.status === "open" && <ItemButton action={act} op="close" id={tid} label={t.ops.close} errors={errors} />}
          {v.status === "running" && v.format === "league" && <ItemButton action={act} op="finish" id={tid} label={t.ops.finish} confirmText={t.ops.finishConfirm} errors={errors} />}
          {["draft", "open", "running"].includes(v.status) && <ItemButton action={act} op="cancel" id={tid} label={t.ops.cancel} tone="danger" confirmText={t.ops.cancelConfirm} errors={errors} />}
        </div>
      </section>

      {editable && (
        <section className={card} aria-labelledby="ent-h">
          <h3 id="ent-h" className="mb-2 text-xl font-extrabold">{t.entriesTitle.replace("{n}", String(v.entries.length)).replace("{max}", String(v.maxEntries))}</h3>
          {v.entries.length === 0 ? (
            <p className="text-muted">{t.noEntries}</p>
          ) : (
            <ol className="mb-4 list-decimal space-y-1 pl-6">
              {v.entries.map((e) => (
                <li key={e.id}>
                  <span className="font-semibold">{e.name}</span>
                  {e.players.join(" & ") !== e.name && <span className="text-sm text-muted"> ({e.players.join(" & ")})</span>}{" "}
                  <ItemButton action={act} op="removeEntry" id={e.id} label="✕" tone="danger" confirmText={t.removeConfirm.replace("{name}", e.name)} errors={errors} />
                </li>
              ))}
            </ol>
          )}
          <ActionForm action={act} submitLabel={t.addEntry} busyLabel={dict.auth.busy} messages={{ saved: t.entryAdded }} errors={errors} className="flex flex-wrap items-end gap-2">
            <input type="hidden" name="op" value="addEntry" />
            {v.teamSize === 2 && (
              <label className="block">
                <span className="mb-1 block text-xs font-bold">{t.teamName}</span>
                <input name="name" maxLength={60} className="min-h-11 w-40 rounded-xl border border-black/15 px-3" />
              </label>
            )}
            <label className="block">
              <span className="mb-1 block text-xs font-bold">{v.teamSize === 2 ? t.player1 : t.player}</span>
              <input name="p1" required maxLength={40} className="min-h-11 w-36 rounded-xl border border-black/15 px-3" />
            </label>
            {v.teamSize === 2 && (
              <label className="block">
                <span className="mb-1 block text-xs font-bold">{t.player2}</span>
                <input name="p2" required maxLength={40} className="min-h-11 w-36 rounded-xl border border-black/15 px-3" />
              </label>
            )}
          </ActionForm>
          {v.entries.length >= 2 && (
            <div className="mt-5 rounded-2xl bg-orange/10 p-4">
              <p className="mb-2 font-bold">{t.startTitle}</p>
              <p className="mb-3 text-sm">{v.format === "knockout" ? t.startKnockout : t.startLeague}</p>
              <ActionForm action={act} submitLabel={`▶ ${t.start}`} busyLabel={dict.auth.busy} messages={{ saved: t.started }} errors={errors} className="space-y-3">
                <input type="hidden" name="op" value="start" />
                <label className="flex items-center gap-2">
                  <input type="checkbox" name="draw" defaultChecked className="h-5 w-5" /> {t.draw_lots}
                </label>
              </ActionForm>
            </div>
          )}
        </section>
      )}

      {v.rounds.length > 0 && (
        <section className="space-y-3" aria-labelledby="sch-h">
          <h3 id="sch-h" className="text-xl font-extrabold">{v.format === "knockout" ? t.bracket : t.schedule}</h3>
          {v.status === "running" && <p className="text-sm text-muted">{t.resultHelp}</p>}
          <Rounds v={v} t={t} staff={{ action: act, errors }} />
        </section>
      )}

      {v.standings && v.rounds.length > 0 && (
        <section className="space-y-3" aria-labelledby="tab-h">
          <h3 id="tab-h" className="text-xl font-extrabold">{t.standings}</h3>
          <StandingsTable v={v} t={t} />
        </section>
      )}

      {editable && (
        <section className={card} aria-labelledby="edit-h">
          <h3 id="edit-h" className="mb-3 text-xl font-extrabold">{t.editTitle}</h3>
          <ActionForm action={act} submitLabel={t.saveChanges} busyLabel={dict.auth.busy} messages={{ saved: t.saved }} errors={errors} className="grid gap-3 sm:grid-cols-2">
            <input type="hidden" name="op" value="update" />
            <TournamentFields
              t={t}
              d={{ name: v.name, format: v.format, teamSize: v.teamSize, date: v.startsAt?.date, time: v.startsAt?.time, maxEntries: v.maxEntries, info: v.info, ...v.settings }}
            />
          </ActionForm>
        </section>
      )}
    </div>
  );
}
