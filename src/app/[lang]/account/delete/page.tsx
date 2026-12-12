import { Suspense } from "react";
import { notFound, redirect } from "next/navigation";
import { hasLocale } from "@/i18n/config";
import { getDictionary, type Dictionary } from "@/i18n/dictionaries";
import { PageShell } from "@/components/PageShell";
import { DeleteAccount } from "@/components/auth/DeleteAccount";
import { getCurrentUser } from "@/server/auth/session";
import { soleOwnerOf } from "@/server/auth/account-data";
import { deleteAccountAction } from "./actions";

export default async function DeletePage({ params }: PageProps<"/[lang]/account/delete">) {
  const { lang } = await params;
  if (!hasLocale(lang)) notFound();
  const dict = await getDictionary(lang);
  return (
    <PageShell lang={lang} title={dict.privacy.deleteTitle}>
      <Suspense fallback={<p>{dict.auth.loading}</p>}>
        <Panel lang={lang} t={dict.privacy} />
      </Suspense>
    </PageShell>
  );
}

async function Panel({ lang, t }: { lang: string; t: Dictionary["privacy"] }) {
  const user = await getCurrentUser();
  if (!user) redirect(`/${lang}/account/login?next=/${lang}/account/delete`);
  const sole = await soleOwnerOf(user.id);
  return <DeleteAccount t={t} lang={lang} isAdmin={user.isPlatformAdmin || user.adminNeeds2fa} soleOwner={sole} action={deleteAccountAction.bind(null, lang)} />;
}
