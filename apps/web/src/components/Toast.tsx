import { createContext, type ReactNode, useCallback, useContext, useMemo, useState } from 'react';

type Kind = 'sukses' | 'galat' | 'info';
interface Item {
  id: number;
  kind: Kind;
  text: string;
}

const Ctx = createContext<((kind: Kind, text: string) => void) | null>(null);
let seq = 0;

/** Notifikasi singkat lewat wilayah aria-live; jenis ditulis sebagai teks, bukan warna saja. */
export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<Item[]>([]);
  const push = useCallback((kind: Kind, text: string) => {
    const id = ++seq;
    setItems((xs) => [...xs, { id, kind, text }]);
    setTimeout(() => setItems((xs) => xs.filter((x) => x.id !== id)), 6000);
  }, []);
  const value = useMemo(() => push, [push]);
  const label: Record<Kind, string> = { sukses: 'Berhasil', galat: 'Galat', info: 'Info' };
  return (
    <Ctx.Provider value={value}>
      {children}
      <div aria-live="polite" role="status" className="fixed bottom-4 right-4 z-50 flex flex-col gap-2">
        {items.map((t) => (
          <div
            key={t.id}
            className={`rounded border-l-4 bg-white px-4 py-3 shadow ${
              t.kind === 'galat' ? 'border-red-800' : t.kind === 'sukses' ? 'border-green-800' : 'border-blue-800'
            }`}
          >
            <strong>{label[t.kind]}:</strong> {t.text}
          </div>
        ))}
      </div>
    </Ctx.Provider>
  );
}

export function useToast() {
  const v = useContext(Ctx);
  if (!v) throw new Error('useToast harus dipakai di dalam ToastProvider');
  return v;
}
