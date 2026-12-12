import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { hasLocale } from "@/i18n/config";
import { getDictionary } from "@/i18n/dictionaries";
import { ScoreModes } from "@/components/scoreboard/ScoreModes";

export async function generateMetadata({ params }: PageProps<"/[lang]/score">): Promise<Metadata> {
  const { lang } = await params;
  if (!hasLocale(lang)) return {};
  const dict = await getDictionary(lang);
  return { title: `${dict.score.title} – OQTime` };
}

export default async function ScorePage({ params }: PageProps<"/[lang]/score">) {
  const { lang } = await params;
  if (!hasLocale(lang)) notFound();
  const dict = await getDictionary(lang);

  return (
    <>
      <header className="bg-navy text-white">
        <div className="mx-auto flex max-w-3xl items-center gap-3 px-4 py-3">
          <Link href={`/${lang}`} className="flex items-center gap-3" aria-label="OQTime">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/icons/icon-192.png" alt="" width={32} height={32} className="rounded-lg ring-1 ring-white/25" />
          </Link>
          <h1 className="text-lg font-extrabold tracking-tight">{dict.score.title}</h1>
        </div>
      </header>
      <main className="flex-1">
        <ScoreModes t={dict.score} f={dict.free} lang={lang} />
      </main>
    </>
  );
}
