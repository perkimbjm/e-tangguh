import type { EquipmentDto, LogisticsDto } from '@etangguh/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '../../../lib/api-client';

export type InventoryKind = 'equipment' | 'logistics';
export type InventoryDto<K extends InventoryKind> = K extends 'equipment'
  ? EquipmentDto
  : LogisticsDto;

export function useInventory<K extends InventoryKind>(fy: number | undefined, kind: K) {
  return useQuery({
    queryKey: ['spm', fy, kind],
    queryFn: () => api<InventoryDto<K>[]>(`/spm/${fy}/${kind}`),
    enabled: !!fy,
  });
}

export function useInventoryActions(fy: number | undefined, kind: InventoryKind) {
  const qc = useQueryClient();
  const onSuccess = () => qc.invalidateQueries({ queryKey: ['spm', fy, kind] });
  const save = useMutation({
    mutationFn: (v: { id?: string; input: Record<string, unknown> }) =>
      v.id
        ? api(`/spm/${fy}/${kind}/${v.id}`, { method: 'PATCH', body: v.input })
        : api(`/spm/${fy}/${kind}`, { method: 'POST', body: v.input }),
    onSuccess,
  });
  const remove = useMutation({
    mutationFn: (id: string) => api(`/spm/${fy}/${kind}/${id}`, { method: 'DELETE' }),
    onSuccess,
  });
  return { save, remove };
}
