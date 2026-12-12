import type { Dictionary } from "@/i18n/dictionaries";

type T = Dictionary["tour"];
export interface FieldDefaults {
  name?: string;
  format?: "knockout" | "league";
  teamSize?: number;
  date?: string;
  time?: string;
  maxEntries?: number;
  info?: string | null;
  selfRegister?: boolean;
  lowestWins?: boolean;
  pointsWin?: number;
  pointsDraw?: number;
  pointsLoss?: number;
}

const inp = "min-h-11 w-full rounded-xl border border-black/15 bg-white px-3";

/** Velden voor nieuw toernooi en wijzigen (in een ActionForm). */
export function TournamentFields({ t, d = {} }: { t: T; d?: FieldDefaults }) {
  return (
    <>
      <label className="block sm:col-span-2">
        <span className="mb-1 block text-sm font-bold">{t.f.name}</span>
        <input name="name" required maxLength={80} defaultValue={d.name ?? ""} placeholder={t.f.namePh} className={inp} />
      </label>
      <label className="block">
        <span className="mb-1 block text-sm font-bold">{t.f.format}</span>
        <select name="format" defaultValue={d.format ?? "knockout"} className={inp}>
          <option value="knockout">{t.formats.knockout}</option>
          <option value="league">{t.formats.league}</option>
        </select>
      </label>
      <label className="block">
        <span className="mb-1 block text-sm font-bold">{t.f.teamSize}</span>
        <select name="teamSize" defaultValue={String(d.teamSize ?? 2)} className={inp}>
          <option value="2">{t.pairs}</option>
          <option value="1">{t.solo}</option>
        </select>
      </label>
      <label className="block">
        <span className="mb-1 block text-sm font-bold">{t.f.date}</span>
        <input name="date" type="date" defaultValue={d.date ?? ""} className={inp} />
      </label>
      <label className="block">
        <span className="mb-1 block text-sm font-bold">{t.f.time}</span>
        <input name="time" type="time" defaultValue={d.time ?? "19:00"} className={inp} />
      </label>
      <label className="block">
        <span className="mb-1 block text-sm font-bold">{t.f.maxEntries}</span>
        <input name="maxEntries" type="number" min={2} max={128} defaultValue={d.maxEntries ?? 16} className={inp} />
      </label>
      <div className="grid grid-cols-3 gap-2">
        {(["pointsWin", "pointsDraw", "pointsLoss"] as const).map((k, i) => (
          <label key={k} className="block">
            <span className="mb-1 block text-xs font-bold">{t.f.points[i]}</span>
            <input name={k} type="number" min={0} max={10} defaultValue={d[k] ?? [3, 1, 0][i]} className={inp} />
          </label>
        ))}
      </div>
      <label className="block sm:col-span-2">
        <span className="mb-1 block text-sm font-bold">{t.f.info}</span>
        <textarea name="info" maxLength={500} rows={3} defaultValue={d.info ?? ""} placeholder={t.f.infoPh} className={`${inp} py-2`} />
        <span className="mt-1 block text-xs text-muted">{t.f.infoNote}</span>
      </label>
      <label className="flex items-center gap-3 sm:col-span-2">
        <input type="checkbox" name="selfRegister" defaultChecked={d.selfRegister ?? true} className="h-5 w-5" /> {t.f.selfRegister}
      </label>
      <label className="flex items-center gap-3 sm:col-span-2">
        <input type="checkbox" name="lowestWins" defaultChecked={d.lowestWins ?? true} className="h-5 w-5" /> {t.f.lowestWins}
      </label>
    </>
  );
}
