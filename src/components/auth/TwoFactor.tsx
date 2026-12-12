"use client";

import { useActionState, useState } from "react";
import type { Dictionary } from "@/i18n/dictionaries";
import type { TwofaState } from "@/app/[lang]/account/2fa/actions";

type T = Dictionary["twofa"];
interface Props {
  t: T;
  mode: "setup" | "verify" | "manage";
  next: string;
  adminNeeds2fa: boolean;
  emailVerified: boolean;
  recoveryLeft: number;
  action: (s: TwofaState, fd: FormData) => Promise<TwofaState>;
}

const card = "rounded-3xl bg-white p-5 ring-1 ring-black/5 space-y-3";
const btn = "min-h-12 rounded-2xl px-5 font-bold disabled:opacity-50";

function CodeForm({ op, label, submit, next, formAction, pending, recovery, danger }: { op: string; label: string; submit: string; next: string; formAction: (fd: FormData) => void; pending: boolean; recovery?: boolean; danger?: boolean }) {
  return (
    <form action={formAction} className="space-y-3">
      <input type="hidden" name="op" value={op} />
      <input type="hidden" name="next" value={next} />
      <label className="block">
        <span className="mb-1 block text-sm font-bold">{label}</span>
        <input
          name="code"
          required
          autoComplete="one-time-code"
          inputMode={recovery ? "text" : "numeric"}
          pattern={recovery ? undefined : "[0-9 ]{6,7}"}
          maxLength={recovery ? 20 : 7}
          placeholder={recovery ? "123456 / abcde-fghij" : "123456"}
          className="min-h-12 w-full rounded-2xl border border-black/15 px-4 text-xl tracking-widest tabular-nums"
        />
      </label>
      <button disabled={pending} className={`${btn} ${danger ? "text-red-700 ring-1 ring-red-200" : "bg-navy text-white"}`}>{submit}</button>
    </form>
  );
}

export function TwoFactor({ t, mode, next, adminNeeds2fa, emailVerified, recoveryLeft, action }: Props) {
  const [state, formAction, pending] = useActionState(action, { status: "idle" } as TwofaState);
  // QR-code onthouden, zodat een foute code niet het hele scherm terugzet.
  const [setup, setSetup] = useState<Extract<TwofaState, { status: "setup" }> | null>(null);
  if (state.status === "setup" && setup !== state) setSetup(state);
  const err = state.status === "error" ? <p role="alert" className="rounded-2xl bg-red-50 px-4 py-3 font-semibold text-red-800">{t.errors[state.error]}</p> : null;

  if (state.status === "codes")
    return (
      <div className={card}>
        <h2 className="text-xl font-extrabold">✅ {t.codesTitle}</h2>
        <p>{t.codesLead}</p>
        <ul className="grid grid-cols-2 gap-2 rounded-2xl bg-black/5 p-3 font-mono text-lg">
          {state.codes.map((c) => (
            <li key={c}>{c}</li>
          ))}
        </ul>
        <div className="flex flex-wrap gap-2">
          <button type="button" className={`${btn} ring-1 ring-black/10`} onClick={() => navigator.clipboard?.writeText(state.codes.join("\n"))}>📋 {t.copy}</button>
          <a className={`${btn} inline-flex items-center bg-navy text-white`} href={next || "?"}>{t.done}</a>
        </div>
      </div>
    );

  if (mode === "verify")
    return (
      <div className={card}>
        <h2 className="text-xl font-extrabold">🔐 {t.verifyTitle}</h2>
        <p>{t.verifyLead}</p>
        {err}
        <CodeForm op="verify" label={t.codeOrRecovery} submit={t.verifySubmit} next={next} formAction={formAction} pending={pending} recovery />
      </div>
    );

  if (mode === "manage")
    return (
      <div className="space-y-4">
        <p className="rounded-2xl bg-green-50 px-4 py-3 font-semibold text-green-900">✅ {t.isOn}</p>
        <p className="text-sm text-muted">{t.recoveryLeft.replace("{n}", String(recoveryLeft))}</p>
        {err}
        <div className={card}>
          <h2 className="text-lg font-extrabold">{t.newCodesTitle}</h2>
          <CodeForm op="recovery" label={t.code} submit={t.newCodes} next={next} formAction={formAction} pending={pending} />
        </div>
        <div className={card}>
          <h2 className="text-lg font-extrabold">{t.disableTitle}</h2>
          <p className="text-sm text-muted">{t.disableLead}</p>
          <CodeForm op="disable" label={t.codeOrRecovery} submit={t.disable} next={next} formAction={formAction} pending={pending} recovery danger />
        </div>
      </div>
    );

  return (
    <div className="space-y-4">
      {adminNeeds2fa && <p className="rounded-2xl bg-orange/15 px-4 py-3 font-semibold">{t.adminRequired}</p>}
      <p>{t.lead}</p>
      {err}
      {!setup ? (
        <form action={formAction}>
          <input type="hidden" name="op" value="start" />
          <button disabled={pending || !emailVerified} className={`${btn} bg-navy text-white`}>{t.start}</button>
          {!emailVerified && <p className="mt-2 text-sm text-muted">{t.errors.unverified}</p>}
        </form>
      ) : (
        <div className={card}>
          <ol className="list-decimal space-y-2 pl-5">
            <li>{t.step1}</li>
            <li>{t.step2}</li>
          </ol>
          {/* eslint-disable-next-line @next/next/no-img-element -- data-URL van de server */}
          <img src={setup.qr} alt={t.qrAlt} width={240} height={240} className="mx-auto rounded-xl" />
          <p className="text-sm text-muted">{t.manual}</p>
          <p className="break-all rounded-xl bg-black/5 p-2 text-center font-mono" data-testid="secret">{setup.secret}</p>
          <p>{t.step3}</p>
          <CodeForm op="confirm" label={t.code} submit={t.confirm} next={next} formAction={formAction} pending={pending} />
        </div>
      )}
    </div>
  );
}
