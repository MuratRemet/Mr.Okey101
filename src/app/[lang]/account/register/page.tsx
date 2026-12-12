import Link from "next/link";
import { Suspense } from "react";
import { notFound } from "next/navigation";
import { hasLocale } from "@/i18n/config";
import { getDictionary } from "@/i18n/dictionaries";
import { PageShell } from "@/components/PageShell";
import { AuthForm } from "@/components/auth/AuthForm";
import { registerAction } from "../actions";

export default async function RegisterPage({ params }: PageProps<"/[lang]/account/register">) {
  const { lang } = await params;
  if (!hasLocale(lang)) notFound();
  const t = (await getDictionary(lang)).auth;
  return (
    <PageShell lang={lang} title={t.register}>
      <h2 className="text-2xl font-extrabold">{t.registerTitle}</h2>
      <p className="mb-6 mt-1 text-muted">{t.registerLead}</p>
      <Suspense fallback={<p>{t.loading}</p>}>
        <AuthForm
          action={registerAction.bind(null, lang)}
          submitLabel={t.register}
          busyLabel={t.busy}
          errors={t.errors}
          fields={[
            { name: "name", label: t.name, type: "text", autoComplete: "nickname", minLength: 2, maxLength: 40 },
            { name: "email", label: t.email, type: "email", autoComplete: "email", maxLength: 254 },
            { name: "password", label: t.password, type: "password", autoComplete: "new-password", hint: t.passwordHint, minLength: 10, maxLength: 200 },
          ]}
        />
      </Suspense>
      <p className="mt-6 text-sm">
        {t.haveAccount}{" "}
        <Link className="font-bold text-purple underline" href={`/${lang}/account/login`}>{t.login}</Link>
      </p>
    </PageShell>
  );
}
