"use client";

import { useActionState } from "react";
import type { Dictionary } from "@/i18n/dictionaries";
import type { DeleteState } from "@/app/[lang]/account/delete/actions";

export function DeleteAccount({ t, lang, isAdmin, soleOwner, action }: { t: Dictionary["privacy"]; lang: string; isAdmin: boolean; soleOwner: string[]; action: (s: DeleteState, fd: FormData) => Promise<DeleteState> }) {
  const [state, formAction, pending] = useActionState(action, { status: "idle" } as DeleteState);
  const blocked = isAdmin || soleOwner.length > 0;
  const err = state.status === "error" ? (t.errors as Record<string, string>)[state.error] ?? t.errors.unknown : null;
  return (
    <div className="space-y-4">
      <p>{t.deleteLead}</p>
      <ul className="list-disc space-y-1 pl-5 text-sm">
        <li>{t.deleteWhat1}</li>
        <li>{t.deleteWhat2}</li>
        <li>{t.deleteWhat3}</li>
      </ul>
      <p className="rounded-2xl bg-black/5 px-4 py-3 text-sm">
        {t.exportFirst}{" "}
        <a href="/api/account/export" download className="font-bold text-purple underline">{t.exportLink}</a>
      </p>
      {isAdmin && <p role="alert" className="rounded-2xl bg-orange/15 px-4 py-3 font-semibold">{t.errors.admin}</p>}
      {soleOwner.length > 0 && (
        <p role="alert" className="rounded-2xl bg-orange/15 px-4 py-3 font-semibold">
          {t.errors.soleOwner} {soleOwner.join(", ")}.{" "}
          <a href={`/${lang}/business`} className="underline">{t.toBusinesses}</a>
        </p>
      )}
      {!blocked && (
        <form action={formAction} className="space-y-3 rounded-3xl bg-white p-5 ring-1 ring-red-200">
          <label className="block">
            <span className="mb-1 block text-sm font-bold">{t.password}</span>
            <input name="password" type="password" required autoComplete="current-password" maxLength={200} className="min-h-12 w-full rounded-2xl border border-black/15 px-4" />
          </label>
          <label className="flex items-start gap-3">
            <input name="confirm" type="checkbox" required className="mt-1 h-5 w-5" />
            <span>{t.confirm}</span>
          </label>
          {err && <p role="alert" className="rounded-2xl bg-red-50 px-4 py-3 font-semibold text-red-800">{err}{state.status === "error" && state.businesses?.length ? ` ${state.businesses.join(", ")}.` : ""}</p>}
          <button disabled={pending} className="min-h-12 rounded-2xl bg-red-700 px-5 font-bold text-white disabled:opacity-50">{t.deleteButton}</button>
        </form>
      )}
    </div>
  );
}
