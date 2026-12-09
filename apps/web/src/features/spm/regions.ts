import type { RegionDto } from '@etangguh/shared';
import { useQuery } from '@tanstack/react-query';
import { api } from '../../lib/api-client';

export function useKelurahanList() {
  return useQuery({
    queryKey: ['regions', 'kelurahan'],
    queryFn: () => api<RegionDto[]>('/regions?level=kelurahan'),
    staleTime: 10 * 60_000,
  });
}
