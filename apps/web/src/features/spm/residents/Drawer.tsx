import { type ReactNode, useEffect, useId, useRef } from 'react';

/** Panel samping berbasis <dialog> modal: fokus terperangkap, Esc menutup. */
export function Drawer({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  useEffect(() => {
    const d = ref.current;
    if (d && !d.open) d.showModal?.();
  }, []);
  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      className="ml-auto mr-0 h-full max-h-full w-full max-w-2xl p-0 backdrop:bg-black/50"
    >
      <div className="flex flex-col gap-4 p-6">
        <div className="flex items-start justify-between gap-2">
          <h2 id={titleId} className="text-xl font-semibold">
            {title}
          </h2>
          <button type="button" onClick={onClose} className="min-h-11 rounded border border-slate-500 px-3">
            Tutup
          </button>
        </div>
        {children}
      </div>
    </dialog>
  );
}
