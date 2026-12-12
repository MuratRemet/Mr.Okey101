"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useLive } from "@/lib/use-live";

type Pulse = { orders: string[]; reservations: string[]; takeovers: string[] };
type T = { on: string; off: string; hint: string; order: string; reservation: string; takeover: string; title: string; test: string };
const KEY = "oqtime_staff_alerts_v1";

/** Korte 'ding-dong' met Web Audio (geen geluidsbestand nodig). */
function chime() {
  try {
    const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const ctx = new Ctx();
    [880, 660].forEach((f, i) => {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.frequency.value = f;
      o.type = "sine";
      g.gain.setValueAtTime(0.0001, ctx.currentTime + i * 0.22);
      g.gain.exponentialRampToValueAtTime(0.4, ctx.currentTime + i * 0.22 + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + i * 0.22 + 0.4);
      o.connect(g).connect(ctx.destination);
      o.start(ctx.currentTime + i * 0.22);
      o.stop(ctx.currentTime + i * 0.22 + 0.45);
    });
    setTimeout(() => void ctx.close(), 1200);
  } catch {}
}

/**
 * Meldingen voor het personeel: geluid, schermmelding en een teller in de tabtitel bij een nieuwe bestelling,
 * reserveringsaanvraag of tafelovername. Staat per toestel aan/uit (browsers laten geluid pas toe na een tik).
 */
export function StaffAlerts({ businessId, t }: { businessId: string; t: T }) {
  const [on, setOn] = useState(false);
  const [counts, setCounts] = useState({ orders: 0, reservations: 0, takeovers: 0 });
  const seen = useRef<Set<string> | null>(null);
  const baseTitle = useRef("");
  const total = useRef(0);

  /** Teller vooraan in de tabtitel; Next.js zet de titel bij verversen terug, dus we zetten hem opnieuw. */
  const applyTitle = useCallback(() => {
    const clean = document.title.replace(/^\(\d+\) /, "");
    baseTitle.current = clean;
    const want = total.current ? `(${total.current}) ${clean}` : clean;
    if (document.title !== want) document.title = want;
  }, []);
  useEffect(() => {
    const el = document.querySelector("title");
    if (!el) return;
    const mo = new MutationObserver(() => applyTitle());
    mo.observe(el, { childList: true, characterData: true, subtree: true });
    return () => mo.disconnect();
  }, [applyTitle]);

  useEffect(() => {
    baseTitle.current = document.title;
    try {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- voorkeur van dit toestel ophalen
      setOn(localStorage.getItem(KEY) === "1");
    } catch {}
  }, []);

  const check = useCallback(async () => {
    const r = await fetch(`/api/business/${businessId}/pulse`, { cache: "no-store" }).catch(() => null);
    if (!r?.ok) return;
    const p = (await r.json()) as Pulse;
    setCounts({ orders: p.orders.length, reservations: p.reservations.length, takeovers: p.takeovers.length });
    const all = [...p.orders.map((x) => `o:${x}`), ...p.reservations.map((x) => `r:${x}`), ...p.takeovers.map((x) => `t:${x}`)];
    if (seen.current) {
      const fresh = all.filter((x) => !seen.current!.has(x));
      if (fresh.length && on) {
        chime();
        const kind = fresh[0][0];
        const body = kind === "o" ? t.order : kind === "r" ? t.reservation : t.takeover;
        if ("Notification" in window && Notification.permission === "granted" && document.visibilityState !== "visible") {
          try {
            new Notification(t.title, { body, tag: "oqtime-staff", icon: "/icons/icon-192.png" });
          } catch {}
        }
      }
    }
    seen.current = new Set(all);
    total.current = p.orders.length + p.reservations.length + p.takeovers.length;
    applyTitle();
  }, [businessId, on, t, applyTitle]);

  useLive(`b:${businessId}`, () => void check());
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- eerste stand ophalen
    void check();
    const id = setInterval(() => document.visibilityState === "visible" && void check(), 30000);
    return () => {
      clearInterval(id);
      document.title = baseTitle.current || document.title;
    };
  }, [check]);

  const toggle = async () => {
    const next = !on;
    setOn(next);
    try {
      localStorage.setItem(KEY, next ? "1" : "0");
    } catch {}
    if (next) {
      chime();
      if ("Notification" in window && Notification.permission === "default") await Notification.requestPermission().catch(() => undefined);
    }
  };

  const badge = (n: number, label: string) =>
    n > 0 ? (
      <span className="rounded-full bg-orange px-2 py-0.5 text-xs font-extrabold text-navy">
        {n} {label}
      </span>
    ) : null;
  return (
    <div className="flex flex-wrap items-center gap-2" aria-live="polite">
      <button type="button" onClick={() => void toggle()} aria-pressed={on} className={`min-h-10 rounded-xl px-3 text-sm font-bold ring-1 ${on ? "bg-green-600 text-white ring-green-600" : "ring-black/10"}`} title={t.hint}>
        {on ? `🔔 ${t.on}` : `🔕 ${t.off}`}
      </button>
      {badge(counts.orders, t.order)}
      {badge(counts.reservations, t.reservation)}
      {badge(counts.takeovers, t.takeover)}
    </div>
  );
}
