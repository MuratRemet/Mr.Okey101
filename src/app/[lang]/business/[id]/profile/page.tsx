import Link from "next/link";
import { Suspense } from "react";
import { notFound, redirect } from "next/navigation";
import { hasLocale } from "@/i18n/config";
import { getDictionary, type Dictionary } from "@/i18n/dictionaries";
import { PageShell } from "@/components/PageShell";
import { ProfileForm } from "@/components/venues/ProfileForm";
import { PhotoManager } from "@/components/venues/PhotoManager";
import { listPhotos } from "@/server/venues/photos";
import { getCurrentUser } from "@/server/auth/session";
import { AccessDenied } from "@/server/business/service";
import { getProfileForEdit } from "@/server/venues/service";
import { profileAction } from "../../profile-actions";

export default function ProfilePage({ params }: PageProps<"/[lang]/business/[id]/profile">) {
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
    <PageShell lang={lang} title={dict.venue.profileTitle}>
      <Edit params={params} dict={dict} />
    </PageShell>
  );
}

async function Edit({ params, dict }: { params: Promise<{ lang: string; id: string }>; dict: Dictionary }) {
  const user = await getCurrentUser();
  const { lang, id } = await params;
  if (!user) redirect(`/${lang}/account/login?next=/${lang}/business/${id}/profile`);
  let data;
  try {
    data = await getProfileForEdit(user.id, id);
  } catch (e) {
    if (e instanceof AccessDenied) notFound();
    throw e;
  }
  const t = dict.venue;
  return (
    <div className="space-y-4">
      <Link href={`/${lang}/business/${id}`} className="text-sm font-semibold text-purple">← {data.name}</Link>
      <h2 className="text-2xl font-extrabold">{t.profileHeading.replace("{business}", data.name)}</h2>
      <p className="text-muted">{t.profileLead}</p>
      {data.profile.listed && (
        <a href={`/${lang}/v/${id}`} className="inline-block font-bold text-purple underline">↗ {t.viewPublic}</a>
      )}
      <section className="rounded-3xl bg-white p-5 ring-1 ring-black/5" aria-labelledby="ph-h">
        <h3 id="ph-h" className="mb-2 text-xl font-extrabold">📷 {t.photosTitle}</h3>
        <PhotoManager businessId={id} initial={await listPhotos(id)} t={t.ph} />
      </section>
      <div className="rounded-3xl bg-white p-5 ring-1 ring-black/5">
        <ProfileForm action={profileAction.bind(null, lang, id)} p={data.profile} t={t} days={dict.res.settings.days} errors={dict.business.errors} />
      </div>
    </div>
  );
}
