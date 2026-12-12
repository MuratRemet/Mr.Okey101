import Link from "next/link";
import { Suspense } from "react";
import { notFound, redirect } from "next/navigation";
import { hasLocale } from "@/i18n/config";
import { getDictionary, type Dictionary } from "@/i18n/dictionaries";
import { PageShell } from "@/components/PageShell";
import { ActionForm } from "@/components/business/ActionForm";
import { TournamentFields } from "@/components/tournaments/TournamentFields";
import { STATUS_CLS } from "@/components/tournaments/Rounds";
import { getCurrentUser } from "@/server/auth/session";
import { AccessDenied, getBusinessOverview } from "@/server/business/service";
import { listTournaments } from "@/server/tournaments/service";
import { tournamentAction } from "../../tournament-actions";

export default function TournamentsPage({ params }: PageProps<"/[lang]/business/[id]/tournaments">) {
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
      <List params={params} dict={dict} />
    </PageShell>
  );
}


async function List({ params, dict }: { params: Promise<{ lang: string; id: string }>; dict: Dictionary }) {
  const user = await getCurrentUser();
  const { lang, id } = await params;
  if (!user) redirect(`/${lang}/account/login?next=/${lang}/business/${id}/tournaments`);
  let b, list;
  try {
    b = await getBusinessOverview(user.id, id);
    list = await listTournaments(user.id, id);
  } catch (e) {
    if (e instanceof AccessDenied) notFound();
    throw e;
  }
  const t = dict.tour;
  return (
    <div className="space-y-6">
      <div>
        <Link href={`/${lang}/business/${id}`} className="text-sm font-semibold text-purple">← {b.name}</Link>
        <h2 className="text-2xl font-extrabold">{t.heading.replace("{business}", b.name)}</h2>
      </div>
      {list.length === 0 ? (
        <p className="text-muted">{t.none}</p>
      ) : (
        <ul className="grid gap-3 sm:grid-cols-2">
          {list.map((x) => (
            <li key={x.id}>
              <Link href={`/${lang}/business/${id}/tournaments/${x.id}`} className="block rounded-3xl bg-white p-5 ring-1 ring-black/5 hover:ring-purple">
                <div className="flex items-baseline justify-between gap-2">
                  <span className="text-lg font-extrabold">🏆 {x.name}</span>
                  <span className={`rounded-full px-2 py-0.5 text-xs font-bold ${STATUS_CLS[x.status]}`}>{t.status[x.status]}</span>
                </div>
                <p className="text-sm text-muted">
                  {t.formats[x.format]} · {x.teamSize === 2 ? t.pairs : t.solo} · {t.entriesN.replace("{n}", String(x.entries)).replace("{max}", String(x.maxEntries))}
                </p>
              </Link>
            </li>
          ))}
        </ul>
      )}
      <section className="rounded-3xl bg-white p-5 ring-1 ring-black/5" aria-labelledby="new-h">
        <h3 id="new-h" className="mb-3 text-xl font-extrabold">{t.newTitle}</h3>
        <ActionForm action={tournamentAction.bind(null, lang, id, "")} submitLabel={t.create} busyLabel={dict.auth.busy} messages={{ saved: t.saved }} errors={{ ...dict.business.errors, ...t.errors }} className="grid gap-3 sm:grid-cols-2">
          <input type="hidden" name="op" value="create" />
          <TournamentFields t={t} />
        </ActionForm>
      </section>
    </div>
  );
}
