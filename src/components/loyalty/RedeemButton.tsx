"use client";

import { useActionState } from "react";
import type { FormState } from "@/app/[lang]/business/actions";

/** Beloning inwisselen voor een klant (met bevestigingsvraag). */
export function RedeemButton({ action, rewardId, customerId, label, confirmText, disabled, errors, done }: { action: (s: FormState, fd: FormData) => Promise<FormState>; rewardId: string; customerId: string; label: string; confirmText: string; disabled: boolean; errors: Record<string, string>; done: string }) {
  const [state, formAction, pending] = useActionState(action, { status: "idle" } as FormState);
  return (
    <form action={formAction} onSubmit={(e) => !window.confirm(confirmText) && e.preventDefault()} className="inline-flex flex-col">
      <input type="hidden" name="op" value="redeem" />
      <input type="hidden" name="id" value={rewardId} />
      <input type="hidden" name="customer" value={customerId} />
      <button disabled={pending || disabled} className="min-h-11 rounded-xl bg-orange px-3 text-sm font-bold text-navy disabled:bg-black/5 disabled:text-black/40">{label}</button>
      {state.status === "error" && <span role="alert" className="text-xs text-red-700">{errors[state.error] ?? errors.unknown}</span>}
      {state.status === "ok" && <span role="status" className="text-xs text-green-800">✓ {done}</span>}
    </form>
  );
}
