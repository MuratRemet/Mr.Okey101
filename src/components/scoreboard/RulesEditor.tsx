"use client";

import type { ExtraPenaltyKind, FinishType, RuleSet101 } from "@/server/game-engine";
import type { Dictionary } from "@/i18n/dictionaries";

type T = Dictionary["score"];

const FINISH_TYPES: FinishType[] = ["normal", "okey", "devam", "elden", "eldenOkey", "eldenDevam"];
const EXTRA_KINDS: ExtraPenaltyKind[] = ["invalidOpening", "sideTileReturned", "playableTileDiscarded", "okeyDiscarded"];

type NumberKey =
  | "unopenedPenalty"
  | "okeyLeftPenalty"
  | "pairsOpenerMultiplier"
  | "finishBonusBase"
  | "pairsFinisherBonusMultiplier"
  | "handsPerMatch"
  | "matchesToWinSeries";
type BoolKey =
  | "multiplyUnopenedPenalty"
  | "pairsFinisherMultipliesPenalties"
  | "clearFinisherPartner"
  | "multiplyExtraPenalties"
  | "clearExtraPenaltiesOfPartner"
  | "allowTieExtraHand"
  | "allowVoidHand";

const NUMBER_KEYS: { key: NumberKey; min: number }[] = [
  { key: "unopenedPenalty", min: 0 },
  { key: "okeyLeftPenalty", min: 0 },
  { key: "pairsOpenerMultiplier", min: 1 },
  { key: "finishBonusBase", min: 0 },
  { key: "pairsFinisherBonusMultiplier", min: 1 },
  { key: "handsPerMatch", min: 1 },
  { key: "matchesToWinSeries", min: 1 },
];
const BOOL_KEYS: BoolKey[] = [
  "multiplyUnopenedPenalty",
  "pairsFinisherMultipliesPenalties",
  "clearFinisherPartner",
  "multiplyExtraPenalties",
  "clearExtraPenaltiesOfPartner",
  "allowTieExtraHand",
  "allowVoidHand",
];

/** Zet invoer om naar een geheel getal ≥ min; lege invoer wordt min. */
const toInt = (v: string, min: number) => Math.max(min, Math.floor(Number(v) || 0));

function NumberField({ label, value, min, onChange }: { label: string; value: number; min: number; onChange: (n: number) => void }) {
  return (
    <label className="flex items-center justify-between gap-3 py-2 text-sm">
      <span className="font-semibold">{label}</span>
      <input
        type="number"
        inputMode="numeric"
        min={min}
        value={value}
        onChange={(e) => onChange(toInt(e.target.value, min))}
        className="min-h-11 w-24 shrink-0 rounded-xl border border-black/10 px-3 text-right font-bold tabular-nums"
      />
    </label>
  );
}

export function RulesEditor({
  t,
  rules,
  standard,
  onChange,
  onReset,
  title,
  intro,
  standardLabel,
  customLabel,
  disabled = false,
}: {
  t: T;
  rules: RuleSet101;
  standard: boolean;
  onChange: (rules: RuleSet101) => void;
  onReset: () => void;
  title?: string;
  intro?: string;
  standardLabel?: string;
  customLabel?: string;
  disabled?: boolean;
}) {
  // Aangepaste regels krijgen een eigen id, zodat opgeslagen spellen later laten zien met welke regels gespeeld is.
  const set = (patch: Partial<RuleSet101>) => {
    const next = { ...rules, ...patch };
    onChange({ ...next, id: "custom", name: t.rulesCustom });
  };

  return (
    <section aria-labelledby="rules-h" className="space-y-4">
      <div>
        <h2 id="rules-h" className="text-xl font-extrabold">{title ?? t.rulesTitle}</h2>
        <p className="mt-1 text-sm text-muted">{intro ?? t.rulesIntro}</p>
        <p className="mt-2 inline-block rounded-full bg-purple/10 px-3 py-1 text-xs font-bold text-purple">
          {standard ? (standardLabel ?? t.rulesStandard) : (customLabel ?? t.rulesCustom)}
        </p>
      </div>
      <fieldset disabled={disabled} className="space-y-4 disabled:opacity-60">

      <div className="divide-y divide-black/5 rounded-3xl bg-white px-4 ring-1 ring-black/5">
        {NUMBER_KEYS.map(({ key, min }) => (
          <NumberField key={key} label={t.rules[key]} value={rules[key]} min={min} onChange={(n) => set({ [key]: n })} />
        ))}
      </div>

      <div className="rounded-3xl bg-white px-4 py-2 ring-1 ring-black/5">
        <h3 className="pt-2 text-sm font-extrabold">{t.rules.finishMultipliers}</h3>
        <div className="grid grid-cols-2 gap-x-4">
          {FINISH_TYPES.map((f) => (
            <NumberField
              key={f}
              label={t.finishTypes[f]}
              value={rules.finishMultipliers[f]}
              min={1}
              onChange={(n) => set({ finishMultipliers: { ...rules.finishMultipliers, [f]: n } })}
            />
          ))}
        </div>
      </div>

      <div className="rounded-3xl bg-white px-4 py-2 ring-1 ring-black/5">
        <h3 className="pt-2 text-sm font-extrabold">{t.rules.extraPenalties}</h3>
        {EXTRA_KINDS.map((k) => (
          <NumberField
            key={k}
            label={t.extraKinds[k]}
            value={rules.extraPenalties[k]}
            min={0}
            onChange={(n) => set({ extraPenalties: { ...rules.extraPenalties, [k]: n } })}
          />
        ))}
      </div>

      <div className="divide-y divide-black/5 rounded-3xl bg-white px-4 ring-1 ring-black/5">
        {BOOL_KEYS.map((key) => (
          <label key={key} className="flex min-h-14 items-center justify-between gap-3 py-2 text-sm font-semibold">
            <span>{t.rules[key]}</span>
            <input type="checkbox" checked={rules[key]} onChange={(e) => set({ [key]: e.target.checked })} className="h-6 w-6 shrink-0" />
          </label>
        ))}
      </div>

      <button
        type="button"
        onClick={onReset}
        disabled={standard}
        className="min-h-12 rounded-2xl px-6 font-semibold ring-1 ring-black/10 disabled:opacity-40"
      >
        {t.rulesReset}
      </button>
      </fieldset>
    </section>
  );
}
