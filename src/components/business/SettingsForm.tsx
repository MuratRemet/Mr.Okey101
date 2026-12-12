"use client";

import { useActionState, useState } from "react";
import type { RuleSet101 } from "@/server/game-engine/types";
import { okey101TeamsArena } from "@/server/game-engine/rulesets/okey101-teams-arena";
import type { Dictionary } from "@/i18n/dictionaries";
import type { BusinessSettingsView } from "@/server/business/service";
import type { FormState } from "@/app/[lang]/business/actions";
import { RulesEditor } from "@/components/scoreboard/RulesEditor";

const input = "mt-1 block min-h-12 w-full rounded-xl border border-black/15 bg-white px-3 text-base font-normal";
const strip = (r: RuleSet101) => JSON.stringify({ ...r, id: "", name: "" });

export function SettingsForm({
  action,
  initial,
  t,
  s,
  busy,
}: {
  action: (state: FormState, fd: FormData) => Promise<FormState>;
  initial: BusinessSettingsView;
  t: Dictionary["business"];
  s: Dictionary["score"];
  busy: string;
}) {
  const [state, formAction, pending] = useActionState(action, { status: "idle" } as FormState);
  const [rules, setRules] = useState<RuleSet101>(initial.rules101);
  const standard = strip(rules) === strip(okey101TeamsArena);
  const ro = !initial.canEdit;

  return (
    <form action={formAction} className="space-y-6">
      {ro && <p className="rounded-2xl bg-orange/10 px-4 py-3 text-sm">{t.readOnly}</p>}
      <fieldset disabled={ro} className="space-y-4 rounded-3xl bg-white p-5 ring-1 ring-black/5">
        <label className="block text-sm font-bold">
          {t.name}
          <input name="name" defaultValue={initial.name} required minLength={2} maxLength={120} className={input} />
        </label>
        <h3 className="pt-2 text-lg font-extrabold">{t.gameplay}</h3>
        <div className="grid gap-3 sm:grid-cols-3">
          <label className="block text-sm font-bold">
            {t.takeoverInactivity}
            <input name="takeoverInactivityMinutes" type="number" min={2} max={240} defaultValue={initial.takeoverInactivityMinutes} className={input} />
          </label>
          <label className="block text-sm font-bold">
            {t.takeoverResponse}
            <input name="takeoverResponseMinutes" type="number" min={1} max={120} defaultValue={initial.takeoverResponseMinutes} className={input} />
          </label>
          <label className="block text-sm font-bold">
            {t.waitingExpiry}
            <input name="waitingSessionExpiryMinutes" type="number" min={5} max={240} defaultValue={initial.waitingSessionExpiryMinutes} className={input} />
          </label>
        </div>
        <label className="flex min-h-12 items-center gap-3 text-sm font-semibold">
          <input name="scoreConfirmationRequired" type="checkbox" defaultChecked={initial.scoreConfirmationRequired} className="h-6 w-6" />
          {t.confirmRequired}
        </label>
        <label className="flex min-h-12 items-center gap-3 text-sm font-semibold">
          <input name="calculatorEnabled" type="checkbox" defaultChecked={initial.calculatorEnabled} className="h-6 w-6" />
          {t.calculatorEnabled}
        </label>
        <label className="flex min-h-12 items-center gap-3 text-sm font-semibold">
          <input name="cameraEnabled" type="checkbox" defaultChecked={initial.cameraEnabled} className="h-6 w-6" />
          {t.cameraEnabled}
        </label>
      </fieldset>

      <input type="hidden" name="rules101" value={JSON.stringify(rules)} />
      <RulesEditor
        t={s}
        rules={rules}
        standard={standard}
        onChange={setRules}
        onReset={() => setRules(okey101TeamsArena)}
        title={t.rulesSection}
        intro={t.rulesNote}
        standardLabel={t.rulesStandard}
        customLabel={t.rulesCustom}
        disabled={ro}
      />

      {state.status === "error" && <p role="alert" className="rounded-xl bg-red-50 px-3 py-2 text-sm font-semibold text-red-800">{t.errors[state.error as keyof typeof t.errors] ?? t.errors.unknown}</p>}
      {state.status === "ok" && <p role="status" className="rounded-xl bg-green-50 px-3 py-2 text-sm text-green-900">{t.saved}</p>}
      {!ro && (
        <button type="submit" disabled={pending} className="sticky bottom-3 min-h-14 w-full rounded-2xl bg-orange px-6 text-lg font-bold text-navy shadow-lg disabled:opacity-60">
          {pending ? busy : t.saveSettings}
        </button>
      )}
    </form>
  );
}
