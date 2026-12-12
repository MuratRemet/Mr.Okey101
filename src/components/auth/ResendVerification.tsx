"use client";

import { useActionState } from "react";
import type { AuthState } from "@/app/[lang]/account/actions";

export function ResendVerification({
  action,
  label,
  done,
  busy,
  errors,
}: {
  action: (state: AuthState) => Promise<AuthState>;
  label: string;
  done: string;
  busy: string;
  errors: Record<string, string>;
}) {
  const [state, formAction, pending] = useActionState(action, { status: "idle" } as AuthState);
  if (state.status === "done") return <p role="status" className="text-sm font-semibold text-green-800">{done}</p>;
  return (
    <form action={formAction}>
      {state.status === "error" && <p role="alert" className="mb-2 text-sm text-red-800">{errors[state.error] ?? errors.unknown}</p>}
      <button type="submit" disabled={pending} className="text-sm font-bold text-purple underline disabled:opacity-60">
        {pending ? busy : label}
      </button>
    </form>
  );
}
