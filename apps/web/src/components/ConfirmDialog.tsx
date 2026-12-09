import { useEffect, useId, useRef } from 'react';

interface Props {
  open: boolean;
  title: string;
  message: string;
  confirmLabel?: string;
  destructive?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

/** Dialog konfirmasi berbasis <dialog> bawaan: fokus terperangkap dan Esc menutup. */
export function ConfirmDialog({ open, title, message, confirmLabel = 'Ya, lanjutkan', destructive, onConfirm, onCancel }: Props) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const descId = useId();

  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal?.();
    if (!open && d.open) d.close();
  }, [open]);

  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      aria-describedby={descId}
      onCancel={(e) => {
        e.preventDefault();
        onCancel();
      }}
      className="max-w-md rounded p-0 backdrop:bg-black/50"
    >
      <div className="flex flex-col gap-4 p-6">
        <h2 id={titleId} className="text-lg font-semibold">
          {title}
        </h2>
        <p id={descId}>{message}</p>
        <div className="flex justify-end gap-2">
          <button type="button" onClick={onCancel} className="min-h-11 rounded border border-slate-500 px-4">
            Batal
          </button>
          <button
            type="button"
            onClick={onConfirm}
            className={`min-h-11 rounded px-4 text-white ${destructive ? 'bg-red-800' : 'bg-blue-800'}`}
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </dialog>
  );
}
