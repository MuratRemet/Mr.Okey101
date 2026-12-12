import Link from "next/link";
import { Suspense } from "react";
import { notFound, redirect } from "next/navigation";
import { hasLocale } from "@/i18n/config";
import { getDictionary, type Dictionary } from "@/i18n/dictionaries";
import { PageShell } from "@/components/PageShell";
import { ActionForm, ItemButton } from "@/components/business/ActionForm";
import { getCurrentUser } from "@/server/auth/session";
import { AccessDenied, getBusinessOverview } from "@/server/business/service";
import { ASSIGNABLE_ROLES, INVITE_DAYS, getTeam } from "@/server/business/team";
import { inviteAction, teamItemAction } from "../../team-actions";

export default function TeamPage({ params }: PageProps<"/[lang]/business/[id]/team">) {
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
    <PageShell lang={lang} title={dict.business.team.title} narrow={false}>
      <Team params={params} dict={dict} />
    </PageShell>
  );
}

const input = "mt-1 block min-h-12 w-full rounded-xl border border-black/15 bg-white px-3 text-base font-normal";
const fill = (s: string, v: Record<string, string>) => s.replace(/\{(\w+)\}/g, (_, k: string) => v[k] ?? "");
const fmt = (iso: string, lang: string) => new Date(iso).toLocaleDateString(lang, { dateStyle: "medium", timeZone: "Europe/Amsterdam" });

async function Team({ params, dict }: { params: Promise<{ lang: string; id: string }>; dict: Dictionary }) {
  const { lang, id } = await params;
  const user = await getCurrentUser();
  if (!user) redirect(`/${lang}/account/login`);
  let b, team;
  try {
    b = await getBusinessOverview(user.id, id);
    team = await getTeam(user.id, id);
  } catch (e) {
    if (e instanceof AccessDenied) notFound();
    throw e;
  }
  const t = dict.business;
  const tt = t.team;
  const errors = { ...t.errors, ...tt.errors };
  const act = teamItemAction.bind(null, lang, id);
  const card = "rounded-3xl bg-white p-5 ring-1 ring-black/5";

  return (
    <div className="space-y-6">
      <div>
        <Link href={`/${lang}/business/${id}`} className="text-sm font-semibold text-purple">← {b.name}</Link>
        <h2 className="text-2xl font-extrabold">{fill(tt.heading, { business: b.name })}</h2>
        <p className="text-muted">{tt.lead}</p>
      </div>

      <section className={card} aria-labelledby="inv-h">
        <h3 id="inv-h" className="mb-3 text-xl font-extrabold">{tt.invite}</h3>
        <ActionForm action={inviteAction.bind(null, lang, id)} submitLabel={tt.send} busyLabel={dict.auth.busy} messages={{ invited: tt.invited, invitedNoMail: tt.invitedNoMail, saved: t.saved }} errors={errors}>
          <label className="block text-sm font-bold">
            {tt.email}
            <input name="email" type="email" required maxLength={254} autoComplete="off" className={input} />
          </label>
          <fieldset>
            <legend className="text-sm font-bold">{tt.role}</legend>
            <div className="mt-1 grid gap-2 sm:grid-cols-2">
              {ASSIGNABLE_ROLES.map((r, i) => (
                <label key={r} className="flex cursor-pointer gap-3 rounded-2xl p-3 ring-1 ring-black/10 has-[:checked]:bg-purple/10 has-[:checked]:ring-purple">
                  <input type="radio" name="role" value={r} defaultChecked={i === ASSIGNABLE_ROLES.length - 1} className="mt-1 h-5 w-5" />
                  <span>
                    <span className="block font-bold">{t.roles[r]}</span>
                    <span className="block text-sm text-muted">{tt.roleHelp[r]}</span>
                  </span>
                </label>
              ))}
            </div>
          </fieldset>
          <label className="block text-sm font-bold">
            {tt.mailLanguage}
            <select name="locale" defaultValue={lang} className={input}>
              <option value="nl">Nederlands</option>
              <option value="tr">Türkçe</option>
              <option value="en">English</option>
            </select>
          </label>
          <p className="text-xs text-muted">{fill(tt.inviteHint, { days: String(INVITE_DAYS) })}</p>
        </ActionForm>
      </section>

      {team.invites.length > 0 && (
        <section className={card} aria-labelledby="open-h">
          <h3 id="open-h" className="mb-2 text-xl font-extrabold">{tt.openInvites}</h3>
          <ul className="divide-y divide-black/5">
            {team.invites.map((i) => (
              <li key={i.id} className="flex flex-wrap items-center justify-between gap-2 py-3">
                <div>
                  <p className="break-all font-bold">{i.email}</p>
                  <p className="text-xs text-muted">{t.roles[i.role]} · {fill(tt.validUntil, { date: fmt(i.expiresAt, lang) })}</p>
                </div>
                <ItemButton action={act} op="revoke" id={i.id} label={tt.revoke} tone="danger" errors={errors} />
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className={card} aria-labelledby="mem-h">
        <h3 id="mem-h" className="mb-2 text-xl font-extrabold">{tt.members}</h3>
        <ul className="divide-y divide-black/5">
          {team.members.map((m) => (
            <li key={m.id} className="flex flex-wrap items-center justify-between gap-2 py-3">
              <div>
                <p className="font-bold">
                  {m.name} {m.isMe && <span className="text-sm font-normal text-muted">{tt.you}</span>}
                </p>
                <p className="break-all text-xs text-muted">{m.email} · {t.roles[m.role]}</p>
              </div>
              {m.role !== "owner" && (
                <div className="flex flex-wrap gap-2">
                  {m.role !== "manager" && <ItemButton action={act} op="makeManager" id={m.id} label={fill(tt.makeRole, { role: t.roles.manager })} errors={errors} />}
                  {m.role !== "service" && <ItemButton action={act} op="makeService" id={m.id} label={fill(tt.makeRole, { role: t.roles.service })} errors={errors} />}
                  <ItemButton action={act} op="remove" id={m.id} label={tt.remove} tone="danger" errors={errors} confirmText={fill(tt.removeConfirm, { name: m.name })} />
                </div>
              )}
            </li>
          ))}
        </ul>
        <p className="mt-3 text-xs text-muted">{tt.ownerNote}</p>
      </section>
    </div>
  );
}
