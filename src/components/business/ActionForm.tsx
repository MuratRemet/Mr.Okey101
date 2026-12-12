"use client";

import { useActionState, useEffect, useRef, type ReactNode } from "react";
import type { FormState } from "@/app/[lang]/business/actions";

const fill = (s: string, vars: Record<string, number> = {}) => s.replace(/\{(\w+)\}/g, (_, k: string) => String(vars[k] ?? ""));

/** Formulier dat een Server Action uitvoert en de uitkomst toont. Wordt na succes leeggemaakt. */
export function ActionForm({
  action,
  submitLabel,
  busyLabel,
  messages,
  errors,
  children,
  className = "space-y-3",
}: {
  action: (state: FormState, fd: FormData) => Promise<FormState>;
  submitLabel: string;
  busyLabel: string;
  messages: Record<string, string>;
  errors: Record<string, string>;
  children: ReactNode;
  className?: string;
}) {
  const [state, formAction, pending] = useActionState(action, { status: "idle" } as FormState);
  const ref = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (state.status === "ok") ref.current?.reset();
  }, [state]);

  let ok: string | null = null;
  if (state.status === "ok") {
    ok = state.message === "createdSkipped"
      ? `${fill(messages.created, { n: state.vars?.n ?? 0 })} ${fill(messages.skipped, { n: state.vars?.s ?? 0 })}`
      : fill(messages[state.message] ?? messages.saved, state.vars);
  }

  return (
    <form ref={ref} action={formAction} className={className}>
      {children}
      {state.status === "error" && (
        <p role="alert" className="rounded-xl bg-red-50 px-3 py-2 text-sm font-semibold text-red-800">
          {errors[state.error] ?? errors.unknown}
        </p>
      )}
      {ok && (
        <p role="status" className="rounded-xl bg-green-50 px-3 py-2 text-sm text-green-900">
          {ok}
        </p>
      )}
      <button type="submit" disabled={pending} className="min-h-12 rounded-2xl bg-orange px-5 font-bold text-navy disabled:opacity-60">
        {pending ? busyLabel : submitLabel}
      </button>
    </form>
  );
}

/** Kleine knop voor één handeling (blokkeren, verwijderen, nieuwe QR), met optionele bevestigingsvraag. */
export function ItemButton({
  action,
  op,
  id,
  label,
  confirmText,
  errors,
  tone = "neutral",
}: {
  action: (state: FormState, fd: FormData) => Promise<FormState>;
  op: string;
  id: string;
  label: string;
  confirmText?: string;
  errors: Record<string, string>;
  tone?: "neutral" | "danger";
}) {
  const [state, formAction, pending] = useActionState(action, { status: "idle" } as FormState);
  return (
    <form
      action={formAction}
      onSubmit={(e) => {
        if (confirmText && !window.confirm(confirmText)) e.preventDefault();
      }}
      className="inline"
    >
      <input type="hidden" name="op" value={op} />
      <input type="hidden" name="id" value={id} />
      <button
        type="submit"
        disabled={pending}
        className={`min-h-10 rounded-xl px-3 text-sm font-semibold ring-1 disabled:opacity-50 ${
          tone === "danger" ? "text-red-700 ring-red-200" : "text-ink ring-black/10"
        }`}
      >
        {label}
      </button>
      {state.status === "error" && <span role="alert" className="ml-2 text-xs text-red-700">{errors[state.error] ?? errors.unknown}</span>}
    </form>
  );
}

/** Tafel vrijgeven door de horeca: reden verplicht, met bevestigingsvraag. */
export function ReleaseForm({
  action,
  id,
  label,
  reasonLabel,
  confirmText,
  errors,
}: {
  action: (state: FormState, fd: FormData) => Promise<FormState>;
  id: string;
  label: string;
  reasonLabel: string;
  confirmText: string;
  errors: Record<string, string>;
}) {
  const [state, formAction, pending] = useActionState(action, { status: "idle" } as FormState);
  return (
    <form
      action={formAction}
      onSubmit={(e) => {
        if (!window.confirm(confirmText)) e.preventDefault();
      }}
      className="mt-2 flex flex-wrap items-end gap-2"
    >
      <input type="hidden" name="op" value="release" />
      <input type="hidden" name="id" value={id} />
      <label className="flex-1 text-xs font-semibold text-muted">
        {reasonLabel}
        <input name="reason" required minLength={2} maxLength={200} className="mt-1 block min-h-10 w-full rounded-xl border border-black/15 px-2 text-sm text-ink" />
      </label>
      <button type="submit" disabled={pending} className="min-h-10 rounded-xl bg-purple px-3 text-sm font-bold text-white disabled:opacity-50">
        {label}
      </button>
      {state.status === "error" && <span role="alert" className="w-full text-xs text-red-700">{errors[state.error] ?? errors.unknown}</span>}
    </form>
  );
}
