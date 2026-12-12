import Link from "next/link";
import { Suspense } from "react";
import { notFound } from "next/navigation";
import { hasLocale } from "@/i18n/config";
import { getDictionary } from "@/i18n/dictionaries";
import { PageShell } from "@/components/PageShell";
import { AuthForm } from "@/components/auth/AuthForm";
import { forgotAction } from "../actions";

export default async function ForgotPage({ params }: PageProps<"/[lang]/account/forgot">) {
  const { lang } = await params;
  if (!hasLocale(lang)) notFound();
  const t = (await getDictionary(lang)).auth;
  return (
    <PageShell lang={lang} title={t.forgotTitle}>
      <p className="mb-6 text-muted">{t.forgotLead}</p>
      <Suspense fallback={<p>{t.loading}</p>}>
        <AuthForm
          action={forgotAction.bind(null, lang)}
          submitLabel={t.forgotSend}
          busyLabel={t.busy}
          errors={t.errors}
          doneMessage={t.forgotSent}
          fields={[{ name: "email", label: t.email, type: "email", autoComplete: "email", maxLength: 254 }]}
        />
      </Suspense>
      <p className="mt-6 text-sm">
        <Link className="font-bold text-purple underline" href={`/${lang}/account/login`}>{t.login}</Link>
      </p>
    </PageShell>
  );
}
