import Link from "next/link";
import { Suspense } from "react";
import { notFound, redirect } from "next/navigation";
import { hasLocale } from "@/i18n/config";
import { getDictionary, type Dictionary } from "@/i18n/dictionaries";
import { PageShell } from "@/components/PageShell";
import { VisionTrainer } from "@/components/admin/VisionTrainer";
import { getCurrentUser } from "@/server/auth/session";

export default async function VisionAdminPage({ params }: PageProps<"/[lang]/admin/vision">) {
  const { lang } = await params;
  if (!hasLocale(lang)) notFound();
  const dict = await getDictionary(lang);
  return (
    <PageShell lang={lang} title={dict.admin.vision.title}>
      <Suspense fallback={<p>{dict.auth.loading}</p>}>
        <Gate lang={lang} dict={dict} />
      </Suspense>
    </PageShell>
  );
}

async function Gate({ lang, dict }: { lang: string; dict: Dictionary }) {
  const user = await getCurrentUser();
  if (!user) redirect(`/${lang}/account/login?next=/${lang}/admin/vision`);
  if (!user.isPlatformAdmin) {
    if (user.adminNeeds2fa) redirect(`/${lang}/account/2fa?next=/${lang}/admin/vision`);
    notFound();
  }
  return (
    <div className="space-y-4">
      <Link href={`/${lang}/admin`} className="text-sm font-semibold text-purple">← {dict.admin.title}</Link>
      <VisionTrainer t={dict.admin.vision} />
    </div>
  );
}
