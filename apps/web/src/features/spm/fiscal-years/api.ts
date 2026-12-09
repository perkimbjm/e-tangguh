import type { CopyForwardSummary, FiscalYearDto, FiscalYearSnapshotDto } from '@etangguh/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '../../../lib/api-client';

export function useSnapshots(fy: number | undefined) {
  return useQuery({
    queryKey: ['spm', 'fiscal-years', fy, 'snapshots'],
    queryFn: () => api<FiscalYearSnapshotDto[]>(`/spm/fiscal-years/${fy}/snapshots`),
    enabled: !!fy,
  });
}

/** Aksi siklus tahun anggaran; semua menyegarkan daftar tahun dan arsip. */
export function useCycleActions() {
  const qc = useQueryClient();
  const onSuccess = () => qc.invalidateQueries({ queryKey: ['spm', 'fiscal-years'] });
  const create = useMutation({
    mutationFn: (v: { year: number; copyFrom?: number }) =>
      api<FiscalYearDto & { copied?: CopyForwardSummary }>('/spm/fiscal-years', {
        method: 'POST',
        body: v,
      }),
    onSuccess,
  });
  const finalize = useMutation({
    mutationFn: (fy: number) =>
      api<FiscalYearDto>(`/spm/fiscal-years/${fy}/finalize`, { method: 'POST' }),
    onSuccess,
  });
  const revise = useMutation({
    mutationFn: (v: { fy: number; reason: string }) =>
      api<FiscalYearDto>(`/spm/fiscal-years/${v.fy}/revisions`, {
        method: 'POST',
        body: { reason: v.reason },
      }),
    onSuccess,
  });
  return { create, finalize, revise };
}

export const archiveHref = (fy: number, rev: number) =>
  `/api/v1/spm/fiscal-years/${fy}/snapshots/${rev}/archive`;
