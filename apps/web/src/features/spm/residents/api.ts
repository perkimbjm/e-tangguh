import type {
  ApproveInput,
  CompletenessRow,
  ResidentCreateInput,
  ResidentDeactivateInput,
  ResidentDetail,
  ResidentListPage,
  ResidentSaveResult,
  ResidentUpdateInput,
  ReturnInput,
} from '@etangguh/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '../../../lib/api-client';

export interface ResidentFilter {
  kelurahanId?: string;
  rw?: string;
  rt?: string;
  status?: 'menunggu' | 'disetujui' | 'dikembalikan';
  q?: string;
  nik?: string;
  active?: 'ya' | 'tidak' | 'semua';
  cursor?: string;
}

/** Menyusun query string tanpa nilai kosong. NIK TIDAK boleh lewat sini (lihat useResidents). */
export function toQuery(params: Record<string, string | undefined>): string {
  const sp = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) if (v) sp.set(k, v);
  const s = sp.toString();
  return s ? `?${s}` : '';
}

const base = (fy: number) => `/spm/${fy}/residents`;

export function useResidents(fy: number | undefined, filter: ResidentFilter) {
  return useQuery({
    queryKey: ['spm', fy, 'residents', filter],
    // Pencarian NIK lewat badan POST agar NIK tidak muncul di URL/log akses.
    queryFn: () =>
      filter.nik
        ? api<ResidentListPage>(`${base(fy!)}/search`, {
            method: 'POST',
            body: Object.fromEntries(Object.entries(filter).filter(([, v]) => v)),
          })
        : api<ResidentListPage>(`${base(fy!)}${toQuery({ ...filter })}`),
    enabled: !!fy,
  });
}

export function useResident(fy: number | undefined, id: string | null) {
  return useQuery({
    queryKey: ['spm', fy, 'resident', id],
    queryFn: () => api<ResidentDetail>(`${base(fy!)}/${id}`),
    enabled: !!fy && !!id,
    staleTime: 0,
    gcTime: 0,
  });
}

function useInvalidate(fy: number | undefined) {
  const qc = useQueryClient();
  return () => qc.invalidateQueries({ queryKey: ['spm', fy] });
}

export function useSaveResident(fy: number | undefined) {
  const invalidate = useInvalidate(fy);
  return useMutation({
    mutationFn: (v: { id?: string; input: ResidentCreateInput | ResidentUpdateInput }) =>
      v.id
        ? api<ResidentSaveResult>(`${base(fy!)}/${v.id}`, { method: 'PATCH', body: v.input })
        : api<ResidentSaveResult>(base(fy!), { method: 'POST', body: v.input }),
    onSuccess: invalidate,
  });
}

export function useDeactivateResident(fy: number | undefined) {
  const invalidate = useInvalidate(fy);
  return useMutation({
    mutationFn: (v: { id: string; input: ResidentDeactivateInput }) =>
      api<ResidentDetail>(`${base(fy!)}/${v.id}/deactivate`, { method: 'POST', body: v.input }),
    onSuccess: invalidate,
  });
}

export function useApproval(fy: number | undefined) {
  const invalidate = useInvalidate(fy);
  return useMutation({
    mutationFn: (
      v: { action: 'approve'; input: ApproveInput } | { action: 'return'; input: ReturnInput },
    ) => api<{ updated: number }>(`${base(fy!)}/${v.action}`, { method: 'POST', body: v.input }),
    onSuccess: invalidate,
  });
}

export function useCompleteness(fy: number | undefined) {
  return useQuery({
    queryKey: ['spm', fy, 'completeness'],
    queryFn: () => api<CompletenessRow[]>(`/spm/${fy}/completeness`),
    enabled: !!fy,
  });
}
