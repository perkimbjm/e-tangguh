import type { OfficerCreateInput, OfficerDto, OfficerUpdateInput } from '@etangguh/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '../../../lib/api-client';

export function useOfficers(
  fy: number | undefined,
  q: { kelurahanId?: string; position?: string; q?: string },
) {
  const params = new URLSearchParams(
    Object.entries(q).filter(([, v]) => !!v) as [string, string][],
  ).toString();
  return useQuery({
    queryKey: ['spm', fy, 'officers', params],
    queryFn: () => api<OfficerDto[]>(`/spm/${fy}/officers${params ? `?${params}` : ''}`),
    enabled: !!fy,
  });
}

export function useOfficerActions(fy: number | undefined) {
  const qc = useQueryClient();
  const onSuccess = () => qc.invalidateQueries({ queryKey: ['spm', fy] });
  const create = useMutation({
    mutationFn: (input: OfficerCreateInput) =>
      api<OfficerDto>(`/spm/${fy}/officers`, { method: 'POST', body: input }),
    onSuccess,
  });
  const update = useMutation({
    mutationFn: (v: { id: string; input: OfficerUpdateInput }) =>
      api<OfficerDto>(`/spm/${fy}/officers/${v.id}`, { method: 'PATCH', body: v.input }),
    onSuccess,
  });
  const remove = useMutation({
    mutationFn: (id: string) =>
      api<{ id: string }>(`/spm/${fy}/officers/${id}`, { method: 'DELETE' }),
    onSuccess,
  });
  return { create, update, remove };
}
