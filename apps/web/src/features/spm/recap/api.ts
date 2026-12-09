import type { RecapDrilldown, RecapFormCode, RecapTable } from '@etangguh/shared';
import { useQuery } from '@tanstack/react-query';
import { api } from '../../../lib/api-client';

export function useRecap(fy: number | undefined, formCode: RecapFormCode) {
  return useQuery({
    queryKey: ['spm', fy, 'recap', formCode],
    queryFn: () => api<RecapTable>(`/spm/${fy}/recap/${formCode}`),
    enabled: !!fy,
  });
}

/** Penelusuran sel: tidak di-cache karena setiap pembukaan dicatat audit oleh server. */
export function useDrilldown(fy: number | undefined, formCode: RecapFormCode, cellKey: string | null) {
  return useQuery({
    queryKey: ['spm', fy, 'recap', formCode, 'cell', cellKey],
    queryFn: () => api<RecapDrilldown>(`/spm/${fy}/recap/${formCode}/cells/${cellKey}/rows`),
    enabled: !!fy && !!cellKey,
    staleTime: 0,
    gcTime: 0,
  });
}
