"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

// Vaste navigatie onderin (MP2 §12): altijd met één tik naar de belangrijkste schermen, groot genoeg voor duimen.
export function BottomNav({ lang, labels }: { lang: string; labels: { home: string; score: string; calc: string; games: string; account: string } }) {
  const path = usePathname() ?? "";
  const items = [
    { href: `/${lang}`, icon: "🏠", label: labels.home, active: path === `/${lang}` },
    { href: `/${lang}/score`, icon: "📋", label: labels.score, active: path.startsWith(`/${lang}/score`) },
    { href: `/${lang}/calculator`, icon: "🧮", label: labels.calc, active: path.startsWith(`/${lang}/calculator`) },
    { href: `/${lang}/account/games`, icon: "📊", label: labels.games, active: path.startsWith(`/${lang}/account/games`) || path.startsWith(`/${lang}/games`) },
    { href: `/${lang}/account`, icon: "👤", label: labels.account, active: path === `/${lang}/account` || path.startsWith(`/${lang}/rules`) || path.startsWith(`/${lang}/business`) },
  ];
  // Op de tafelpagina (na de QR-scan) staat de tafelapp centraal: daar geen balk.
  if (path.startsWith(`/${lang}/t/`)) return null;
  return (
    <nav aria-label="OQTime" className="fixed inset-x-0 bottom-0 z-40 border-t border-black/10 bg-white/95 pb-[env(safe-area-inset-bottom)] backdrop-blur print:hidden">
      <ul className="mx-auto grid max-w-xl grid-cols-5">
        {items.map((i) => (
          <li key={i.href}>
            <Link href={i.href} aria-current={i.active ? "page" : undefined} className={`flex min-h-14 flex-col items-center justify-center gap-0.5 text-[11px] font-semibold ${i.active ? "text-purple" : "text-muted"}`}>
              <span aria-hidden="true" className="text-xl leading-none">{i.icon}</span>
              {i.label}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
