"use client";

import { useActionState } from "react";
import { testMailAction, type TestMailState } from "@/app/[lang]/admin/actions";
import type { Dictionary } from "@/i18n/dictionaries";

type T = Dictionary["admin"]["mail"];
type Summary = { configured: boolean; host: string; port: number; user: string; from: string; passLength: number };

export function MailTest({ t, summary }: { t: T; summary: Summary }) {
  const [state, action, pending] = useActionState<TestMailState>(testMailAction, { status: "idle" });
  const row = (k: string, v: string) => (
    <div className="flex justify-between gap-3 py-1">
      <dt className="text-muted">{k}</dt>
      <dd className="break-all text-right font-mono text-sm">{v || "–"}</dd>
    </div>
  );
  return (
    <div className="space-y-3">
      <dl className="divide-y divide-black/5 text-sm">
        {row("SMTP_HOST", summary.host)}
        {row("SMTP_PORT", String(summary.port))}
        {row("SMTP_USER", summary.user)}
        {row("SMTP_PASS", summary.passLength ? `${"•".repeat(summary.passLength)} (${summary.passLength})` : "")}
        {row("MAIL_FROM", summary.from)}
      </dl>
      {summary.configured && summary.passLength !== 16 && summary.host.includes("gmail") && <p className="rounded-2xl bg-orange/10 px-4 py-3 text-sm">{t.passLength}</p>}
      <form action={action}>
        <button disabled={pending} className="min-h-12 rounded-2xl bg-purple px-5 font-bold text-white disabled:opacity-50">
          {pending ? t.sending : t.send}
        </button>
      </form>
      <div role="status" aria-live="polite">
        {state.status === "ok" && <p className="rounded-2xl bg-green-50 px-4 py-3 font-semibold text-green-900">{t.ok.replace("{email}", state.to)}</p>}
        {state.status === "error" && (
          <div className="space-y-1 rounded-2xl bg-red-50 px-4 py-3 text-red-900">
            <p className="font-bold">{t.errors[state.kind]}</p>
            {state.message && <p className="break-all font-mono text-xs">{state.message}</p>}
          </div>
        )}
      </div>
    </div>
  );
}
