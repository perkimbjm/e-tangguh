import { HAZARDS, type HazardCode } from '@etangguh/shared';

/** Kotak centang jenis bencana sesuai urutan kolom Form 5.A.2. */
export function HazardCheckboxes({
  legend,
  value,
  onChange,
  allowed,
}: {
  legend: string;
  value: HazardCode[];
  onChange: (v: HazardCode[]) => void;
  /** Bila diisi, hanya jenis ini yang dapat dipilih (mis. jenis kawasan). */
  allowed?: HazardCode[];
}) {
  const toggle = (c: HazardCode, on: boolean) => onChange(on ? [...value, c] : value.filter((x) => x !== c));
  return (
    <fieldset className="rounded border border-slate-300 p-3">
      <legend className="px-1 text-sm font-medium">{legend}</legend>
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
        {HAZARDS.map((h) => {
          const disabled = !!allowed && !allowed.includes(h.code);
          return (
            <label key={h.code} className={`flex min-h-11 items-center gap-2 ${disabled ? 'text-slate-500' : ''}`}>
              <input
                type="checkbox"
                className="h-5 w-5"
                disabled={disabled}
                checked={value.includes(h.code)}
                onChange={(e) => toggle(h.code, e.target.checked)}
              />
              {h.name}
            </label>
          );
        })}
      </div>
    </fieldset>
  );
}
