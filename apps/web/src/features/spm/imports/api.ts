import type { ImportFormCode, ImportPreview, RegionMappingInput } from '@etangguh/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '../../../lib/api-client';

const base = (fy: number) => `/spm/${fy}/imports`;

export function templateUrl(formCode: ImportFormCode, fy?: number): string {
  return `/api/v1/spm/templates/${encodeURIComponent(formCode)}${fy ? `?fy=${fy}` : ''}`;
}

export function errorsUrl(fy: number, id: string): string {
  return `/api/v1${base(fy)}/${id}/errors.xlsx`;
}

export function useImport(fy: number | undefined, id: string | null) {
  return useQuery({
    queryKey: ['spm', fy, 'import', id],
    queryFn: () => api<ImportPreview>(`${base(fy!)}/${id}`),
    enabled: !!fy && !!id,
  });
}

export function useImportActions(fy: number | undefined) {
  const qc = useQueryClient();
  const store = (p: ImportPreview) => qc.setQueryData(['spm', fy, 'import', p.id], p);
  const upload = useMutation({
    mutationFn: (v: { file: File; formCode: ImportFormCode; sheetName?: string }) => {
      const fd = new FormData();
      fd.append('formCode', v.formCode);
      if (v.sheetName) fd.append('sheetName', v.sheetName);
      fd.append('file', v.file);
      return api<ImportPreview>(base(fy!), { method: 'POST', body: fd });
    },
    onSuccess: store,
  });
  const mapRegions = useMutation({
    mutationFn: (v: { id: string; input: RegionMappingInput }) =>
      api<ImportPreview>(`${base(fy!)}/${v.id}/region-mapping`, { method: 'POST', body: v.input }),
    onSuccess: store,
  });
  const confirm = useMutation({
    mutationFn: (id: string) => api<ImportPreview>(`${base(fy!)}/${id}/confirm`, { method: 'POST' }),
    onSuccess: (p) => {
      store(p);
      void qc.invalidateQueries({ queryKey: ['spm', fy, 'residents'] });
    },
  });
  const cancel = useMutation({
    mutationFn: (id: string) => api<ImportPreview>(`${base(fy!)}/${id}/cancel`, { method: 'POST' }),
    onSuccess: store,
  });
  return { upload, mapRegions, confirm, cancel };
}
