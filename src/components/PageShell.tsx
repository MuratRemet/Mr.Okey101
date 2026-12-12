import Link from "next/link";
import type { ReactNode } from "react";

/** Eenvoudige pagina-opmaak met OQTime-kop, voor schermen buiten de startpagina. */
export function PageShell({ lang, title, children, narrow = true }: { lang: string; title: string; children: ReactNode; narrow?: boolean }) {
  return (
    <>
      <header className="bg-navy text-white">
        <div className={`mx-auto flex ${narrow ? "max-w-md" : "max-w-3xl"} items-center gap-3 px-4 py-3`}>
          <Link href={`/${lang}`} aria-label="OQTime" className="shrink-0">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/icons/icon-192.png" alt="" width={32} height={32} className="rounded-lg ring-1 ring-white/25" />
          </Link>
          <h1 className="text-lg font-extrabold tracking-tight">{title}</h1>
        </div>
      </header>
      <main className={`mx-auto w-full flex-1 ${narrow ? "max-w-md" : "max-w-3xl"} px-4 py-6`}>{children}</main>
    </>
  );
}
