import { Suspense } from "react";
import { notFound } from "next/navigation";
import { hasLocale } from "@/i18n/config";
import { getDictionary } from "@/i18n/dictionaries";
import { PageShell } from "@/components/PageShell";
import { AuthForm } from "@/components/auth/AuthForm";
import { resetAction } from "../actions";

export default async function ResetPage({ params }: PageProps<"/[lang]/account/reset">) {
  const { lang } = await params;
  if (!hasLocale(lang)) notFound();
  const t = (await getDictionary(lang)).auth;
  return (
    <PageShell lang={lang} title={t.resetTitle}>
      <Suspense fallback={<p>{t.loading}</p>}>
        <AuthForm
          action={resetAction.bind(null, lang)}
          withToken
          submitLabel={t.resetSave}
          busyLabel={t.busy}
          errors={t.errors}
          fields={[{ name: "password", label: t.newPassword, type: "password", autoComplete: "new-password", hint: t.passwordHint, minLength: 10, maxLength: 200 }]}
        />
      </Suspense>
    </PageShell>
  );
}
