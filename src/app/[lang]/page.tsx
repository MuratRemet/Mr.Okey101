import Link from "next/link";
import { Suspense } from "react";
import { notFound } from "next/navigation";
import { QueryNotice } from "@/components/auth/QueryNotice";
import { hasLocale, localeNames, locales } from "@/i18n/config";
import { getDictionary } from "@/i18n/dictionaries";

export default async function Home({ params }: PageProps<"/[lang]">) {
  const { lang } = await params;
  if (!hasLocale(lang)) notFound();
  const dict = await getDictionary(lang);

  return (
    <>
      <header className="bg-navy text-white">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-4 px-5 py-4">
          <div className="flex items-center gap-3">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/icons/icon-192.png" alt="" width={36} height={36} className="rounded-lg ring-1 ring-white/25" />
            <span className="text-lg font-extrabold tracking-tight">OQTime</span>
          </div>
          <div className="flex items-center gap-2">
          <Link href={`/${lang}/business`} className="hidden rounded-full px-3 py-1.5 text-sm font-semibold text-white hover:bg-white/10 sm:inline">
            {dict.auth.myBusinesses}
          </Link>
          <Link href={`/${lang}/account`} className="rounded-full px-3 py-1.5 text-sm font-semibold text-white hover:bg-white/10">
            {dict.auth.account}
          </Link>
          <nav aria-label={dict.nav.language} className="flex gap-1 text-sm">
            {locales.map((l) => (
              <Link
                key={l}
                href={`/${l}`}
                hrefLang={l}
                aria-current={l === lang ? "page" : undefined}
                className={`rounded-full px-3 py-1.5 font-semibold ${
                  l === lang ? "bg-white text-navy" : "text-white/80 hover:bg-white/10"
                }`}
              >
                <span className="sr-only">{localeNames[l]}</span>
                <span aria-hidden="true">{l.toUpperCase()}</span>
              </Link>
            ))}
          </nav>
          </div>
        </div>
      </header>

      <main className="flex-1">
        <div className="mx-auto max-w-5xl px-5 pt-4 empty:hidden">
          <Suspense fallback={null}>
            <QueryNotice param="deleted" message={dict.privacy.deleted} />
          </Suspense>
        </div>
        <section className="bg-navy pb-16 pt-10 text-white">
          <div className="mx-auto max-w-5xl px-5">
            <span className="inline-block rounded-full bg-orange/15 px-3 py-1 text-xs font-bold uppercase tracking-wider text-orange">
              {dict.badge}
            </span>
            <h1 className="mt-5 text-4xl font-extrabold leading-tight tracking-tight sm:text-6xl">
              {dict.hero.title}
            </h1>
            <p className="mt-5 max-w-2xl text-lg leading-relaxed text-white/80">{dict.hero.lead}</p>
            <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:items-center">
              <p className="flex min-h-14 items-center gap-3 rounded-2xl bg-orange px-6 text-lg font-bold text-navy">
                <span aria-hidden="true">▣</span>
                <span>
                  {dict.hero.primary}
                  <span className="block text-sm font-semibold text-navy/70">{dict.hero.primaryNote}</span>
                </span>
              </p>
              <Link
                href={`/${lang}/venues`}
                className="inline-flex min-h-14 items-center justify-center rounded-2xl bg-purple px-7 font-bold text-white hover:bg-purple/90"
              >
                🔎 {dict.venue.findTitle}
              </Link>
              <Link
                href={`/${lang}/score`}
                className="inline-flex min-h-14 items-center justify-center rounded-2xl bg-white px-7 font-bold text-navy hover:bg-white/90"
              >
                {dict.hero.scoreboard}
              </Link>
              <Link
                href={`/${lang}/calculator`}
                className="inline-flex min-h-14 items-center justify-center rounded-2xl border border-white/30 px-7 font-bold text-white hover:bg-white/10"
              >
                {dict.hero.calculator}
              </Link>
            </div>
          </div>
        </section>

        <section className="mx-auto max-w-5xl px-5 py-14">
          <h2 className="text-2xl font-extrabold tracking-tight">{dict.steps.title}</h2>
          <ol className="mt-6 grid gap-4 sm:grid-cols-3">
            {dict.steps.items.map((step, i) => (
              <li key={step.title} className="rounded-3xl bg-white p-6 shadow-sm ring-1 ring-black/5">
                <span className="grid h-10 w-10 place-items-center rounded-xl bg-purple/10 font-extrabold text-purple">
                  {i + 1}
                </span>
                <h3 className="mt-4 text-lg font-bold">{step.title}</h3>
                <p className="mt-2 leading-relaxed text-muted">{step.text}</p>
              </li>
            ))}
          </ol>
        </section>

        <section className="mx-auto grid max-w-5xl gap-4 px-5 pb-16 sm:grid-cols-2">
          <div className="rounded-3xl bg-navy-2 p-7 text-white">
            <h2 className="text-xl font-extrabold">{dict.homeBusiness.title}</h2>
            <p className="mt-3 leading-relaxed text-white/80">{dict.homeBusiness.text}</p>
          </div>
          <div className="rounded-3xl bg-white p-7 ring-1 ring-black/5">
            <h2 className="text-xl font-extrabold">{dict.install.title}</h2>
            <ul className="mt-3 space-y-2 leading-relaxed text-muted">
              <li>{dict.install.android}</li>
              <li>{dict.install.ios}</li>
            </ul>
          </div>
        </section>
      </main>

      <footer className="border-t border-black/5 py-6 text-center text-sm text-muted">{dict.footer}</footer>
    </>
  );
}
