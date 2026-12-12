import { Suspense } from "react";
import { notFound } from "next/navigation";
import { hasLocale } from "@/i18n/config";
import { getDictionary } from "@/i18n/dictionaries";
import { PageShell } from "@/components/PageShell";
import { AuthForm } from "@/components/auth/AuthForm";
import { verifyAction } from "../actions";

// Bevestigen gebeurt pas na een tik op de knop, zodat virusscanners die mail-links openen het token niet opgebruiken.
export default async function VerifyPage({ params }: PageProps<"/[lang]/account/verify">) {
  const { lang } = await params;
  if (!hasLocale(lang)) notFound();
  const t = (await getDictionary(lang)).auth;
  return (
    <PageShell lang={lang} title={t.verifyTitle}>
      <p className="mb-6 text-muted">{t.verifyLead}</p>
      <Suspense fallback={<p>{t.loading}</p>}>
        <AuthForm action={verifyAction.bind(null, lang)} withToken submitLabel={t.verifyButton} busyLabel={t.busy} errors={t.errors} fields={[]} />
      </Suspense>
    </PageShell>
  );
}
