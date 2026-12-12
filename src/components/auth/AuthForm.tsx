"use client";

import { useActionState } from "react";
import { useSearchParams } from "next/navigation";
import type { AuthState } from "@/app/[lang]/account/actions";

export interface Field {
  name: string;
  label: string;
  type: "text" | "email" | "password";
  autoComplete: string;
  hint?: string;
  minLength?: number;
  maxLength?: number;
}

interface Props {
  action: (state: AuthState, fd: FormData) => Promise<AuthState>;
  fields: Field[];
  submitLabel: string;
  busyLabel: string;
  errors: Record<string, string>;
  doneMessage?: string;
  /** Neemt ?token=… uit de adresbalk mee als verborgen veld (voor herstel- en bevestigingslinks). */
  withToken?: boolean;
}

export function AuthForm({ action, fields, submitLabel, busyLabel, errors, doneMessage, withToken }: Props) {
  const [state, formAction, pending] = useActionState(action, { status: "idle" } as AuthState);
  const search = useSearchParams();
  const token = search.get("token") ?? "";
  const next = search.get("next") ?? "";

  if (state.status === "done" && doneMessage) {
    return (
      <p role="status" className="rounded-2xl bg-green-50 px-4 py-3 text-green-900">
        {doneMessage}
      </p>
    );
  }

  const values = state.status === "error" ? state.values ?? {} : {};

  return (
    <form action={formAction} className="space-y-4" noValidate={false}>
      {withToken && <input type="hidden" name="token" value={token} />}
      {next && <input type="hidden" name="next" value={next} />}
      {state.status === "error" && (
        <p role="alert" className="rounded-2xl bg-red-50 px-4 py-3 text-sm font-semibold text-red-800">
          {errors[state.error] ?? errors.unknown}
        </p>
      )}
      {fields.map((f) => (
        <label key={f.name} className="block text-sm font-bold">
          {f.label}
          <input
            name={f.name}
            type={f.type}
            autoComplete={f.autoComplete}
            required
            minLength={f.minLength}
            maxLength={f.maxLength}
            defaultValue={f.type === "password" ? undefined : values[f.name]}
            aria-describedby={f.hint ? `${f.name}-hint` : undefined}
            className="mt-1 block min-h-12 w-full rounded-xl border border-black/15 bg-white px-3 text-base font-normal"
          />
          {f.hint && (
            <span id={`${f.name}-hint`} className="mt-1 block text-xs font-normal text-muted">
              {f.hint}
            </span>
          )}
        </label>
      ))}
      <button
        type="submit"
        disabled={pending}
        className="min-h-14 w-full rounded-2xl bg-orange px-6 text-lg font-bold text-navy disabled:opacity-60"
      >
        {pending ? busyLabel : submitLabel}
      </button>
    </form>
  );
}
