import { useEffect, useId, useRef, useState } from 'react';

interface Props {
  year: number | null;
  pending: boolean;
  error?: string;
  onSubmit: (reason: string) => void;
  onCancel: () => void;
}

/** Dialog pembukaan revisi: alasan wajib (min. 10 karakter) dan ikut tercatat di arsip revisi berikutnya. */
export function RevisionDialog({ year, pending, error, onSubmit, onCancel }: Props) {
  const ref = useRef<HTMLDialogElement>(null);
  const id = useId();
  const [reason, setReason] = useState('');
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (year !== null && !d.open) {
      setReason('');
      d.showModal?.();
    }
    if (year === null && d.open) d.close();
  }, [year]);
  const tooShort = reason.trim().length < 10;
  return (
    <dialog
      ref={ref}
      aria-labelledby={`${id}-t`}
      onCancel={(e) => {
        e.preventDefault();
        onCancel();
      }}
      className="w-full max-w-lg rounded p-0 backdrop:bg-black/50"
    >
      <form
        className="flex flex-col gap-4 p-6"
        onSubmit={(e) => {
          e.preventDefault();
          if (!tooShort) onSubmit(reason.trim());
        }}
      >
        <h2 id={`${id}-t`} className="text-lg font-semibold">
          Buka revisi TA {year}
        </h2>
        <p className="text-sm">
          Tahun akan kembali dapat diubah dengan nomor revisi baru. Arsip final sebelumnya tetap
          tersimpan dan dapat diunduh.
        </p>
        <label htmlFor={`${id}-r`} className="text-sm font-medium">
          Alasan revisi <span aria-hidden="true">*</span>
        </label>
        <textarea
          id={`${id}-r`}
          required
          minLength={10}
          maxLength={1000}
          rows={4}
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          aria-describedby={error ? `${id}-e` : undefined}
          className="rounded border border-slate-500 p-2"
        />
        {error && (
          <p id={`${id}-e`} role="alert" className="text-sm text-red-800">
            {error}
          </p>
        )}
        <div className="flex justify-end gap-2">
          <button
            type="button"
            onClick={onCancel}
            className="min-h-11 rounded border border-slate-500 px-3"
          >
            Batal
          </button>
          <button
            type="submit"
            disabled={pending || tooShort}
            className="min-h-11 rounded bg-blue-800 px-3 text-white disabled:opacity-50"
          >
            Buka revisi
          </button>
        </div>
      </form>
    </dialog>
  );
}
