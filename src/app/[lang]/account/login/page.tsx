import Link from "next/link";
import { Suspense } from "react";
import { notFound } from "next/navigation";
import { hasLocale } from "@/i18n/config";
import { getDictionary } from "@/i18n/dictionaries";
import { PageShell } from "@/components/PageShell";
import { AuthForm } from "@/components/auth/AuthForm";
import { QueryNotice } from "@/components/auth/QueryNotice";
import { loginAction } from "../actions";

export default async function LoginPage({ params }: PageProps<"/[lang]/account/login">) {
  const { lang } = await params;
  if (!hasLocale(lang)) notFound();
  const t = (await getDictionary(lang)).auth;
  return (
    <PageShell lang={lang} title={t.login}>
      <h2 className="mb-6 text-2xl font-extrabold">{t.loginTitle}</h2>
      <Suspense fallback={<p>{t.loading}</p>}>
        <QueryNotice param="reset" message={t.resetDone} />
        <AuthForm
          action={loginAction.bind(null, lang)}
          submitLabel={t.login}
          busyLabel={t.busy}
          errors={t.errors}
          fields={[
            { name: "email", label: t.email, type: "email", autoComplete: "email", maxLength: 254 },
            { name: "password", label: t.password, type: "password", autoComplete: "current-password", maxLength: 200 },
          ]}
        />
      </Suspense>
      <p className="mt-6 text-sm">
        <Link className="font-bold text-purple underline" href={`/${lang}/account/forgot`}>{t.forgot}</Link>
      </p>
      <p className="mt-3 text-sm">
        {t.noAccount}{" "}
        <Link className="font-bold text-purple underline" href={`/${lang}/account/register`}>{t.register}</Link>
      </p>
    </PageShell>
  );
}
