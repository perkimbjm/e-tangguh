import type { RegionChoice } from '@etangguh/shared';
import { type FormEvent, useState } from 'react';
import { Drawer } from '../residents/Drawer';

/** Memilih padanan kelurahan untuk ejaan berkas yang mirip lebih dari satu nama (skor 0,5-0,9). */
export function RegionMappingDialog({
  choices,
  busy,
  onSubmit,
  onClose,
}: {
  choices: RegionChoice[];
  busy: boolean;
  onSubmit: (picked: { spelling: string; kelurahanId: string }[]) => void;
  onClose: () => void;
}) {
  const [picked, setPicked] = useState<Record<string, string>>(() =>
    Object.fromEntries(choices.map((c) => [c.spelling, c.chosenId ?? ''])),
  );
  const submit = (e: FormEvent) => {
    e.preventDefault();
    onSubmit(
      Object.entries(picked)
        .filter(([, id]) => id)
        .map(([spelling, kelurahanId]) => ({ spelling, kelurahanId })),
    );
  };
  return (
    <Drawer title="Pilih padanan kelurahan" onClose={onClose}>
      <form onSubmit={submit} className="flex flex-col gap-4">
        {choices.map((c) => (
          <fieldset key={c.spelling} className="rounded border border-slate-300 p-3">
            <legend className="px-1 font-medium">
              "{c.spelling}" ({c.rows} baris)
            </legend>
            {c.candidates.map((k) => (
              <label key={k.id} className="flex min-h-11 items-center gap-2">
                <input
                  type="radio"
                  className="h-5 w-5"
                  name={c.spelling}
                  checked={picked[c.spelling] === k.id}
                  onChange={() => setPicked((p) => ({ ...p, [c.spelling]: k.id }))}
                />
                {k.name} <span className="text-xs text-slate-700">(kemiripan {Math.round(k.score * 100)}%)</span>
              </label>
            ))}
            {c.candidates.length === 0 && <p>Tidak ada kandidat; perbaiki nama di berkas lalu unggah ulang.</p>}
          </fieldset>
        ))}
        <div className="flex justify-end gap-2">
          <button type="button" onClick={onClose} className="min-h-11 rounded border border-slate-500 px-4">
            Batal
          </button>
          <button type="submit" disabled={busy} className="min-h-11 rounded bg-blue-800 px-4 text-white">
            Terapkan pilihan
          </button>
        </div>
      </form>
    </Drawer>
  );
}
