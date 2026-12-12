import Link from "next/link";
import { Suspense } from "react";
import { notFound, redirect } from "next/navigation";
import { hasLocale } from "@/i18n/config";
import { getDictionary, type Dictionary } from "@/i18n/dictionaries";
import { PageShell } from "@/components/PageShell";
import { SettingsForm } from "@/components/business/SettingsForm";
import { getCurrentUser } from "@/server/auth/session";
import { AccessDenied, getBusinessSettings } from "@/server/business/service";
import { updateSettingsAction } from "../../actions";

export default function SettingsPage({ params }: PageProps<"/[lang]/business/[id]/settings">) {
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
    <PageShell lang={lang} title={dict.business.settings} narrow={false}>
      <Settings params={params} dict={dict} />
    </PageShell>
  );
}

async function Settings({ params, dict }: { params: Promise<{ lang: string; id: string }>; dict: Dictionary }) {
  const { lang, id } = await params;
  const user = await getCurrentUser();
  if (!user) redirect(`/${lang}/account/login`);
  let settings;
  try {
    settings = await getBusinessSettings(user.id, id);
  } catch (e) {
    if (e instanceof AccessDenied) notFound();
    throw e;
  }
  const t = dict.business;
  return (
    <div className="space-y-4">
      <Link href={`/${lang}/business/${id}`} className="text-sm font-semibold text-purple">← {settings.name}</Link>
      <h2 className="text-2xl font-extrabold">{t.settingsTitle.replace("{business}", settings.name)}</h2>
      <SettingsForm action={updateSettingsAction.bind(null, lang, id)} initial={settings} t={t} s={dict.score} busy={dict.auth.busy} />
    </div>
  );
}
