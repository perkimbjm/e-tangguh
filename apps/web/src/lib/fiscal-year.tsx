import type { FiscalYearDto } from '@etangguh/shared';
import { useQuery } from '@tanstack/react-query';
import { createContext, type ReactNode, useContext, useMemo, useState } from 'react';
import { api } from './api-client';

interface FiscalYearValue {
  years: FiscalYearDto[];
  selected: FiscalYearDto | null;
  select: (year: number) => void;
}

const Ctx = createContext<FiscalYearValue | null>(null);
const STORAGE_KEY = 'etg.tahunAnggaran';

export function useFiscalYearsQuery(enabled = true) {
  return useQuery({ queryKey: ['spm', 'fiscal-years'], queryFn: () => api<FiscalYearDto[]>('/spm/fiscal-years'), enabled });
}

/** Tahun anggaran aktif dipilih sekali dan dipakai semua layar SPM. */
export function FiscalYearProvider({ children, enabled }: { children: ReactNode; enabled: boolean }) {
  const q = useFiscalYearsQuery(enabled);
  const [chosen, setChosen] = useState<number | null>(() => {
    const v = Number(localStorage.getItem(STORAGE_KEY));
    return Number.isInteger(v) && v > 0 ? v : null;
  });
  const value = useMemo<FiscalYearValue>(() => {
    const years = q.data ?? [];
    const selected = years.find((y) => y.year === chosen) ?? years[0] ?? null;
    return {
      years,
      selected,
      select: (year) => {
        localStorage.setItem(STORAGE_KEY, String(year));
        setChosen(year);
      },
    };
  }, [q.data, chosen]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useFiscalYear(): FiscalYearValue {
  const v = useContext(Ctx);
  if (!v) throw new Error('useFiscalYear harus dipakai di dalam FiscalYearProvider');
  return v;
}
