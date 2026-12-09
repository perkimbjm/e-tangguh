import type { HazardZoneDto, HazardZoneInput } from '@etangguh/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '../../../lib/api-client';

export function useHazardZones(fy: number | undefined, kelurahanId?: string) {
  return useQuery({
    queryKey: ['spm', fy, 'hazard-zones', kelurahanId ?? null],
    queryFn: () => api<HazardZoneDto[]>(`/spm/${fy}/hazard-zones${kelurahanId ? `?kelurahan=${kelurahanId}` : ''}`),
    enabled: !!fy,
  });
}

export function useHazardZoneActions(fy: number | undefined) {
  const qc = useQueryClient();
  const onSuccess = () => qc.invalidateQueries({ queryKey: ['spm', fy, 'hazard-zones'] });
  const save = useMutation({
    mutationFn: (v: { id?: string; input: HazardZoneInput }) =>
      v.id
        ? api<HazardZoneDto>(`/spm/${fy}/hazard-zones/${v.id}`, { method: 'PATCH', body: v.input })
        : api<HazardZoneDto>(`/spm/${fy}/hazard-zones`, { method: 'POST', body: v.input }),
    onSuccess,
  });
  const remove = useMutation({
    mutationFn: (id: string) => api<{ id: string }>(`/spm/${fy}/hazard-zones/${id}`, { method: 'DELETE' }),
    onSuccess,
  });
  return { save, remove };
}
